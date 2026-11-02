import {expect,it,vi} from 'vitest';
import {bindRequest,execute,failure,prepare,provesNoOriginalReceipt} from './client';
import {ids,terms,schedule,stubRpc,receiptFor} from './test-fixtures';
const intent={command:'C01' as const,title:'Criar',args:{p_terms:terms,p_schedule:schedule}};
it('prévia não chama escritor nem cria UUID e execução envia exatamente a revisão contratada',async()=>{
 const rpc=vi.fn(stubRpc(async(p,c)=>receiptFor(p,c))),signal=new AbortController().signal;
 const p=await prepare(rpc,ids.space,intent,signal);expect(rpc.mock.calls.some(c=>c[0]==='create_personal_recurrence')).toBe(false);
 const request=bindRequest(p,ids.event);expect((await execute(rpc,ids.space,request,signal)).request_id).toBe(ids.event);
 expect(rpc.mock.calls.at(-1)?.[1]).toEqual({p_request_id:ids.event,p_expected:p.expected,p_review:p.review,...intent.args});
});
it('replay integral conserva UUID, payload e revisão; não usa Q06 como recuperação',async()=>{
 let calls=0;const rpc=vi.fn(stubRpc(async(p,c)=>{if(++calls===1)throw TypeError('Transporte interrompido');return receiptFor(p,c,true);})),signal=new AbortController().signal;
 const request=bindRequest(await prepare(rpc,ids.space,intent,signal),ids.event);
 await expect(execute(rpc,ids.space,request,signal)).rejects.toThrow();expect((await execute(rpc,ids.space,request,signal)).replayed).toBe(true);
 const posts=rpc.mock.calls.filter(c=>c[0]==='create_personal_recurrence');expect(posts).toHaveLength(2);expect(posts[0][1]).toEqual(posts[1][1]);expect(rpc.mock.calls.some(c=>c[0]==='get_personal_recurrence_receipt')).toBe(false);
});
it('recusa sucesso com recibo de outro pedido/espaço ou proposta substituída',async()=>{
 for(const field of ['request','space','proposal']){const rpc=stubRpc(async(p,c)=>{const r=receiptFor(p,c);if(field==='request')r.request_id=ids.other;if(field==='space')r.space_id=ids.other;if(field==='proposal')r.result={decision:{different:true}};return r;});const signal=new AbortController().signal;const req=bindRequest(await prepare(rpc,ids.space,intent,signal),ids.event);await expect(execute(rpc,ids.space,req,signal)).rejects.toThrow();}
});
it('distingue revisão obsoleta de resposta incerta e não promete COMMIT após 57014',()=>{
 expect(failure({code:'55000',message:'S4_REVIEW_CONFLICT'}).kind).toBe('review');
 for(const code of ['57014','40001','40P01'])expect(failure({code}).kind).toBe('uncertain');
 expect(failure({code:'23514'}).kind).toBe('rejected');expect(failure(TypeError('offline')).kind).toBe('uncertain');
});
it('só conflito contratual após lookup do recibo resolve incerteza anterior sem sucesso',()=>{expect(provesNoOriginalReceipt({code:'55000',message:'S4_REVIEW_CONFLICT'})).toBe(true);for(const code of ['42501','22023','23514','23505','40P01','40001','57014'])expect(provesNoOriginalReceipt({code,message:'S4_REVIEW_CONFLICT'})).toBe(false);expect(provesNoOriginalReceipt({code:'55000',message:'S4_CURSOR_CONFLICT'})).toBe(false);});
