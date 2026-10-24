import {describe,it,expect} from 'vitest';
import {readImportReceipt} from './contracts';
const space='10000000-0000-4000-8000-000000000001',uuid='10000000-0000-4000-8000-000000000002';
const row={ordinal:1,decision:'expense',date:'2020-01-02',amount_minor:'-5000',description:'Fictício'};
const request={id:uuid,data:{account_id:uuid,rows:[row]}};
const receipt={version:1,space_id:space,batch_id:uuid,request_id:uuid,account_id:uuid,replayed:false,undone:false,rows:[{...row,line_id:uuid,entry_id:uuid}]};
describe('S3 recibo integral',()=>{
 it('valida conteúdo, multiplicidade e vínculo além do UUID',()=>{
  expect(readImportReceipt(receipt,request,space)).toEqual(receipt);
  for(const rows of [[],[receipt.rows[0],receipt.rows[0]],[{...receipt.rows[0],amount_minor:'-4999'}],[{...receipt.rows[0],decision:'ignore'}]])expect(()=>readImportReceipt({...receipt,rows},request,space)).toThrow();
 });
});
