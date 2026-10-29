import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import {connect} from '../../scripts/local-db.mjs';
import {auth,tx,fixture,create,command,preview,invocation,view,bank,addition,allocateArgs,terms,schedule} from './helpers/recurrence.mjs';

async function waiting(observer,pid){
 const end=performance.now()+4000;
 while(performance.now()<end){const r=(await observer.query('select wait_event_type from pg_stat_activity where pid=$1',[pid])).rows[0];if(r?.wait_event_type==='Lock')return;await pause(20);}
 assert.fail('Second real connection did not reach a database lock');
}
// The first callback returns BEFORE its real COMMIT. The second must wait.
async function race(f,first,second,expected){
 const a=await connect(),b=await connect(),observer=await connect();let pending;
 try{
  const pid=(await b.query('select pg_backend_pid() pid')).rows[0].pid;
  await a.query('begin');await a.query("set local statement_timeout='8s'");await auth(a,f.user);const one=await first(a);
  await b.query('begin');await b.query("set local statement_timeout='8s'");await auth(b,f.user);
  pending=second(b).then(value=>({value}),error=>({error}));
  await waiting(observer,pid);await a.query('commit');
  const two=await pending;
  if(expected){assert.equal(two.error?.code,expected);await b.query('rollback');}
  else{if(two.error)throw two.error;await b.query('commit');}
  return {one,two:two.value};
 }finally{await a.query('rollback');await b.query('rollback');await a.end();await b.end();await observer.end();}
}
const sqlCommand=(c,args,p,id=randomUUID())=>async db=>(await db.query(invocation(c,args,p,id))).rows[0].r;
const correction=(f,entry,amount='3000')=>db=>db.query('select public.correct_personal_movement($1,$2,$3,$4)',[randomUUID(),entry,'Correção concorrente fictícia',{version:1,kind:'expense',account_id:f.account,destination_account_id:null,amount_minor:amount,effective_on:'2020-01-02',description:'Substituto fictício',category_id:null}]);
async function setup(){const db=await connect();const f=await fixture(db);const made=await create(db,f);return {db,f,key:{series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'}};}

for(const first of ['S1-D','S4'])test(`M1 corrida: C10 × correção S1-D, ${first} primeiro`,async()=>{
 const {db,f,key}=await setup();try{const fact=await bank(db,f,'4000');const args=allocateArgs(key,[addition(f,fact.entry_id)]);const p=await preview(db,f,'C10',args,key);
 if(first==='S1-D'){
  await race(f,correction(f,fact.entry_id),sqlCommand('C10',args,p),'55000');
  assert.equal((await db.query('select count(*)::int n from public.recurrence_allocations where space_id=$1',[f.space])).rows[0].n,0);
 }else{
  await race(f,sqlCommand('C10',args,p),correction(f,fact.entry_id));
  const v=await view(db,f,key);assert.equal(v.attendance.gross_effective_minor,'0');assert.equal(v.attendance.needs_review,true);
 }
 }finally{await db.end();}
});

for(const c of ['C06','C08'])for(const first of ['S1-D','S4'])test(`M1 AT-01: ${c} revalida evidência JÁ vinculada, ${first} primeiro`,async()=>{
 const {db,f,key}=await setup();try{const fact=await bank(db,f,'4000');
 await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)],c==='C08'?{mode:'confirmed',amount_minor:'10000'}:null));
 const args=c==='C06'?{p_key:key,p_mode:'confirm',p_due_minor:'4000',p_reason:'Confirmar com atendimento existente'}:{p_key:key,p_due_minor:'4000',p_reason:'Redução real da obrigação',p_supplier_reduction_confirmed:true};
 const p=await preview(db,f,c,args,key);
 if(first==='S1-D')await race(f,correction(f,fact.entry_id),sqlCommand(c,args,p),'55000');
 else{await race(f,sqlCommand(c,args,p),correction(f,fact.entry_id));const v=await view(db,f,key);assert.equal(v.due.amount_minor,'4000');assert.equal(v.attendance.gross_effective_minor,'0');assert.equal(v.attendance.needs_review,true);}
 }finally{await db.end();}
});

for(const c of ['C06','C08','C07'])for(const first of [c,'C10'])test(`M1 corrida: ${c} × C10, ${first} primeiro`,async()=>{
 const {db,f,key}=await setup();try{
  if(c==='C08')await command(db,f,'C06',{p_key:key,p_mode:'confirm',p_due_minor:'10000',p_reason:'Valor inicial'});
  const fact=await bank(db,f,'4000');const a=allocateArgs(key,[addition(f,fact.entry_id)]);
  const b=c==='C06'?{p_key:key,p_mode:'confirm',p_due_minor:'10000',p_reason:'Confirmar'}:c==='C08'?{p_key:key,p_due_minor:'4000',p_reason:'Redução real',p_supplier_reduction_confirmed:true}:{p_key:key,p_reason:'Isenção real',p_supplier_waiver_confirmed:true};
  const pa=await preview(db,f,'C10',a,key),pb=await preview(db,f,c,b,key);
  await race(f,first===c?sqlCommand(c,b,pb):sqlCommand('C10',a,pa),first===c?sqlCommand('C10',a,pa):sqlCommand(c,b,pb),'55000');
  const v=await view(db,f,key);assert.ok(!(v.intent==='waived'&&BigInt(v.attendance.gross_effective_minor)>0n));
 }finally{await db.end();}
});

for(const first of ['C09','C04'])test(`M1 corrida: reabertura × cancelamento, ${first} primeiro`,async()=>{
 const {db,f,key}=await setup();try{await command(db,f,'C07',{p_key:key,p_reason:'Isenção real',p_supplier_waiver_confirmed:true});
 const a={p_key:key,p_due:{mode:'unknown',amount_minor:null},p_reason:'Reabrir sem inventar D'};
 const b={p_series_id:key.series_id,p_segment_id:key.segment_id,p_action:'cancel',p_from_ordinal:'1',p_until_ordinal:null,p_reason:'Cancelar livres'};
 const pa=await preview(db,f,'C09',a,key),pb=await preview(db,f,'C04',b);
 await race(f,first==='C09'?sqlCommand('C09',a,pa):sqlCommand('C04',b,pb),first==='C09'?sqlCommand('C04',b,pb):sqlCommand('C09',a,pa),'55000');
 assert.deepEqual((await view(db,f,key)).key,key);
 }finally{await db.end();}
});

test('M1 corrida: replay simultâneo aguarda COMMIT e retorna o mesmo recibo/IDs',async()=>{
 const {db,f,key}=await setup();try{const args={p_key:key,p_mode:'confirm',p_due_minor:'10000',p_reason:'Confirmação única'};const p=await preview(db,f,'C06',args,key);const id=randomUUID();
 const result=await race(f,sqlCommand('C06',args,p,id),sqlCommand('C06',args,p,id));assert.deepEqual(result.two,{...result.one,replayed:true});
 assert.equal((await db.query('select count(*)::int n from public.recurrence_operation_receipts where space_id=$1 and request_id=$2',[f.space,id])).rows[0].n,1);
 }finally{await db.end();}
});

test('M1 corrida: duas ocorrências disputam origem ainda sem F08; nenhuma capacidade repartida',async()=>{
 const {db,f,key}=await setup();try{const fact=await bank(db,f);const other={...key,ordinal:'1'};const a=allocateArgs(key,[addition(f,fact.entry_id,'4000')]),b=allocateArgs(other,[addition(f,fact.entry_id,'6000')]);
 const pa=await preview(db,f,'C10',a,key),pb=await preview(db,f,'C10',b,other);
 await race(f,sqlCommand('C10',a,pa),sqlCommand('C10',b,pb),'55000');
 const rows=(await db.query('select count(*)::int n,sum(amount_minor)::text amount from public.recurrence_allocations where space_id=$1',[f.space])).rows[0];assert.deepEqual(rows,{n:1,amount:'4000'});
 }finally{await db.end();}
});

for(const first of ['contexto','S4'])test(`M1 corrida: fuso/dia financeiro × confirmação, ${first} primeiro`,async()=>{
 const {db,f,key}=await setup();try{const args={p_key:key,p_mode:'confirm',p_due_minor:'10000',p_reason:'Dia e contexto revistos'};const p=await preview(db,f,'C06',args,key);
 const change=async conn=>{await conn.query('reset role');return conn.query("update public.financial_spaces set timezone='Pacific/Kiritimati' where id=$1",[f.space]);};
 if(first==='contexto')await race(f,change,sqlCommand('C06',args,p),'55000');
 else await race(f,sqlCommand('C06',args,p),change);
 }finally{await db.end();}
});

for(const action of ['refund','correct','settings','payment'])for(const first of ['S2','S4'])test(`M1 corrida: C10 × S2 ${action}, ${first} primeiro`,async()=>{
 const db=await connect();try{const f=await fixture(db);
 const cardCall=(conn,card,rev,act,data)=>conn.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),card,String(rev),act,data]);
 const card=(await tx(db,f.user,()=>cardCall(db,null,0,'create',{name:'Cartão fictício',closing_day:10,due_day:17}))).rows[0].r;
 const buy=(await tx(db,f.user,()=>cardCall(db,card.card_id,1,'purchase',{amount_minor:'10000',effective_on:'2020-01-02'}))).rows[0].r;
 const initial={p_terms:{...terms(f),payment:{medium:'card',account_id:null,card_id:card.card_id}},p_schedule:schedule};
 const initialPreview=await preview(db,f,'C01',initial);const made=await tx(db,f.user,async()=>(await db.query(invocation('C01',initial,initialPreview))).rows[0].r);
 const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const args=allocateArgs(key,[{origin:{kind:'card_purchase',transaction_id:buy.transaction_id},amount_minor:'10000',expected_origin_revision:'0',replaces_allocation_id:null}]);const p=await preview(db,f,'C10',args,key);
 const invoice=action==='payment'?(await tx(db,f.user,()=>db.query("select public.get_personal_cards(p_as_of=>'2020-01-02',p_from=>'2020-01-02') r"))).rows[0].r.cards[0].agenda.invoices[0].id:null;
 const data=action==='refund'?{amount_minor:'10000',effective_on:'2020-01-02',description:'Devolução real',purchase_root_id:buy.transaction_id}:action==='correct'?{transaction_id:buy.transaction_id,reason:'Compra incorreta',replacement:null}:action==='settings'?{name:'Cartão fictício',archived:true}:{amount_minor:'3000',effective_on:'2020-01-02',description:'Pagamento parcial real',invoice_id:invoice,account_id:f.account};
 const old=conn=>cardCall(conn,card.card_id,2,action,data);
 if(first==='S2')await race(f,old,sqlCommand('C10',args,p),'55000');
 else{await race(f,sqlCommand('C10',args,p),old);const v=await view(db,f,key);if(action==='settings'||action==='payment'){assert.equal(v.configuration.pending,action==='settings');assert.equal(v.attendance.gross_effective_minor,'10000');assert.equal(v.attendance.needs_review,false);assert.equal(v.attendance.evidence_meaning,'card_consumption_not_bank_settlement');}else assert.equal(v.attendance.needs_review,true);}
 }finally{await db.end();}
});

for(const sameRequest of [false,true])test(`M1 corrida: dois C10 na mesma origem/ocorrência, UUID igual=${sameRequest}`,async()=>{
 const {db,f,key}=await setup();try{const fact=await bank(db,f,'10000');const args=allocateArgs(key,[addition(f,fact.entry_id)]);const p=await preview(db,f,'C10',args,key);const id=randomUUID();
 const result=await race(f,sqlCommand('C10',args,p,id),sqlCommand('C10',args,p,sameRequest?id:randomUUID()),sameRequest?null:'55000');
 if(sameRequest)assert.deepEqual(result.two,{...result.one,replayed:true});
 assert.equal((await db.query('select count(*)::int n from public.recurrence_allocations where space_id=$1',[f.space])).rows[0].n,1);
 assert.equal((await view(db,f,key)).attendance.gross_effective_minor,'4000');
 }finally{await db.end();}
});

for(const first of ['C02','C14'])test(`M1 corrida: natureza prospectiva × proteção individual, ${first} primeiro`,async()=>{
 const {db,f,key}=await setup();try{
 const a={p_series_id:key.series_id,p_segment_id:key.segment_id,p_from_ordinal:'0',p_terms:{...terms(f),nature:'subscription'},p_reason:'Natureza prospectiva'};
 const b={p_key:key,p_override:{name:'Condição protegida'},p_intent:null,p_reason:'Exceção individual'};
 const pa=await preview(db,f,'C02',a),pb=await preview(db,f,'C14',b,key);
 await race(f,first==='C02'?sqlCommand('C02',a,pa):sqlCommand('C14',b,pb),first==='C02'?sqlCommand('C14',b,pb):sqlCommand('C02',a,pa),'55000');
 const v=await view(db,f,key);assert.equal(v.conditions.nature,first==='C02'?'subscription':'recurring_bill');
 }finally{await db.end();}
});

for(const first of ['S1-C','S4'])test(`M1 corrida: classificação usa partida de categoria, ${first} primeiro`,async()=>{
 const {db,f,key}=await setup();try{const fact=await bank(db,f,'4000');
 const category=await tx(db,f.user,async()=>(await db.query("select public.create_personal_category($1,'expense','Categoria fictícia') r",[randomUUID()])).rows[0].r);
 const projection=(await db.query('select private.s4a_origin_projection($1,$2) r',[f.space,{kind:'bank',entry_id:fact.entry_id,account_id:f.account}])).rows[0].r;
 assert.notEqual(projection.classification_line_id,projection.line_id);
 const revision=(await db.query('select coalesce(max(revision),0)::text r from public.line_category_events where space_id=$1 and line_id=$2',[f.space,projection.classification_line_id])).rows[0].r;
 const args=allocateArgs(key,[addition(f,fact.entry_id)]);const p=await preview(db,f,'C10',args,key);
 const classify=conn=>conn.query('select public.classify_personal_movement($1,$2,$3,$4,$5)',[randomUUID(),fact.entry_id,category.category_id,revision,'Classificação explícita']);
 if(first==='S1-C')await race(f,classify,sqlCommand('C10',args,p),'55000');
 else{await race(f,sqlCommand('C10',args,p),classify);assert.equal((await view(db,f,key)).attendance.gross_effective_minor,'4000');}
 }finally{await db.end();}
});

for(const first of ['S2','C13'])test(`M1 corrida: LF-02 × correção de refund, ${first} primeiro`,async()=>{
 const db=await connect();try{const f=await fixture(db);
 const cc=(conn,card,rev,action,data)=>conn.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),card,String(rev),action,data]);
 const card=(await tx(db,f.user,()=>cc(db,null,0,'create',{name:'Cartão fictício',closing_day:10,due_day:17}))).rows[0].r;
 const buy=(await tx(db,f.user,()=>cc(db,card.card_id,1,'purchase',{amount_minor:'10000',effective_on:'2020-01-02'}))).rows[0].r;
 const initial={p_terms:{...terms(f),payment:{medium:'card',account_id:null,card_id:card.card_id}},p_schedule:schedule};const initp=await preview(db,f,'C01',initial);
 const made=await tx(db,f.user,async()=>(await db.query(invocation('C01',initial,initp))).rows[0].r);
 const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const a=await command(db,f,'C10',allocateArgs(key,[{origin:{kind:'card_purchase',transaction_id:buy.transaction_id},amount_minor:'10000',expected_origin_revision:'0',replaces_allocation_id:null}]));
 const refund=(await tx(db,f.user,()=>cc(db,card.card_id,2,'refund',{amount_minor:'10000',effective_on:'2020-01-02',description:'Devolução real',purchase_root_id:buy.transaction_id}))).rows[0].r;
 const args={p_key:key,p_proofs:[{allocation_id:a.changes.allocation_ids[0],refund_transaction_ids:[refund.transaction_id]}],p_obligation_closed_confirmed:true,p_reason:'Obrigação encerrada'};const p=await preview(db,f,'C13',args,key);
 const correct=conn=>cc(conn,card.card_id,3,'correct',{transaction_id:refund.transaction_id,reason:'Estorno incorreto',replacement:null});
 if(first==='S2')await race(f,correct,sqlCommand('C13',args,p),'55000');
 else{await race(f,sqlCommand('C13',args,p),correct);assert.equal((await view(db,f,key)).attendance.closure_valid,false);}
 }finally{await db.end();}
});

for(const first of ['S3','S4'])test(`M1 corrida: C10 × desfazer criação S3, ${first} primeiro`,async()=>{
 const {db,f,key}=await setup();try{
 const data={version:1,account_id:f.account,file_digest:'a'.repeat(64),source_digest:null,parser:'s3:1:csv',mapping:null,rows:[{ordinal:1,decision:'expense',date:'2020-01-02',amount_minor:'-4000',description:'Importada fictícia',external_id:null,entry_id:null,category_id:null,reason:null,distinct:false}]};
 const batch=await tx(db,f.user,async()=>{const snapshot=(await db.query('select public.preview_personal_import($1) r',[data])).rows[0].r;return(await db.query('select public.confirm_personal_import($1,$2) r',[randomUUID(),{...data,snapshot}])).rows[0].r;});
 const args=allocateArgs(key,[addition(f,batch.rows[0].entry_id)]);const p=await preview(db,f,'C10',args,key);
 const undo=conn=>conn.query('select public.undo_personal_import($1,$2,$3,false)',[randomUUID(),batch.batch_id,'Desfazer fictício']);
 if(first==='S3')await race(f,undo,sqlCommand('C10',args,p),'55000');
 else{await race(f,sqlCommand('C10',args,p),undo);assert.equal((await view(db,f,key)).attendance.gross_effective_minor,'0');}
 }finally{await db.end();}
});
