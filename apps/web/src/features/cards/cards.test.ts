import { describe,it,expect,vi } from 'vitest';
import { readCards } from './contracts';
import { runOperation } from '../ledger/operation';
import type { Rpc } from '../ledger/contracts';
const space='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',card='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const request='cccccccc-cccc-4ccc-8ccc-cccccccccccc',operation='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const view=()=>({version:1,space_id:space,as_of:'2026-10-16',today:'2026-10-16',from:'2026-10-01',horizon:'2026-11-16',cards:[],
 cash_minor:'9900000000000001',cash_flow_minor:'0',card_obligations_minor:'0',projected_cash_minor:'9900000000000001',consumption_minor:'0',card_consumption_minor:'0',card_credit_minor:'0'});
const body={p_request_id:request,p_card_id:null,p_expected_revision:'0',p_action:'create',p_data:{name:'Cartão fictício',closing_day:10,due_day:17}};
const receipt={version:1,space_id:space,card_id:card,request_id:request,operation_id:operation,action:'create',revision:'1',replayed:false};
describe('S2 contracts',()=>{
 it('preserves aggregates beyond Number safe precision and validates projection',()=>{
  expect(readCards(view(),space).cash_minor).toBe('9900000000000001');
  expect(()=>readCards({...view(),cash_minor:9900000000000000},space)).toThrow();
  expect(()=>readCards({...view(),projected_cash_minor:'9900000000000000'},space)).toThrow();
  expect(()=>readCards({...view(),space_id:card},space)).toThrow();
 });
 it('server replay validates the complete payload after an uncertain response',async()=>{
  const rpc=vi.fn<Rpc>().mockRejectedValueOnce(new Error('Resposta perdida')).mockResolvedValueOnce({...receipt,replayed:true});
  await expect(runOperation(rpc,'mutate_personal_card','card_mutate',body,space,AbortSignal.timeout(1000))).resolves.toMatchObject({card_id:card,replayed:true});
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(rpc.mock.calls.every(([method,params])=>method==='mutate_personal_card'&&params===body)).toBe(true);
 });
 it('does not report success for UUID payload conflict, stale revision or forged receipt',async()=>{
  for(const [details,kind] of [['IDEMPOTENCY_CONFLICT','conflict'],['CARD_REVISION_CONFLICT','stale'],['PAYMENT_EXCEEDS_OUTSTANDING','input']]) {
   const rpc=vi.fn<Rpc>().mockRejectedValue({details});
   await expect(runOperation(rpc,'mutate_personal_card','card_mutate',body,space,AbortSignal.timeout(1000))).rejects.toMatchObject({kind});
   expect(rpc).toHaveBeenCalledTimes(1);
  }
  const rpc=vi.fn<Rpc>().mockResolvedValue({...receipt,request_id:operation});
  await expect(runOperation(rpc,'mutate_personal_card','card_mutate',body,space,AbortSignal.timeout(1000))).rejects.toThrow();
 });
});
