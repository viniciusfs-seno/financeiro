import {describe,it,expect} from 'vitest';
import {readFutureDateProblem,readImportReceipt} from './contracts';
const space='10000000-0000-4000-8000-000000000001',uuid='10000000-0000-4000-8000-000000000002';
const row={ordinal:1,decision:'expense',date:'2020-01-02',amount_minor:'-5000',description:'Fictício'};
const request={id:uuid,data:{account_id:uuid,parser:'s3:1:csv',rows:[row]}};
const receipt={version:1,space_id:space,batch_id:uuid,request_id:uuid,account_id:uuid,parser:'s3:1:csv',replayed:false,undone:false,rows:[{...row,reason:null,line_id:uuid,entry_id:uuid}]};
describe('S3 recibo integral',()=>{
 it('confere origem da reconciliação com a identidade revisada, sem aceitar origem arbitrária ou decisão duplicate',()=>{
  const origin='10000000-0000-4000-8000-000000000003';
  const source={...row,decision:'link',entry_id:uuid,external_id:'FITID-FICTICIO'};
  const req={...request,data:{...request.data,rows:[source],snapshot:{identities:[{external_id:source.external_id,entry_id:origin}]}}};
  const approved={...receipt,rows:[{...receipt.rows[0],...source,reconciled_from_entry_id:origin}]};expect(readImportReceipt(approved,req,space)).toBeTruthy();
  for(const reconciled_from_entry_id of [uuid,space,'não uuid'])expect(()=>readImportReceipt({...approved,rows:[{...approved.rows[0],reconciled_from_entry_id}]},req,space)).toThrow();
  expect(()=>readImportReceipt({...approved,rows:[{...approved.rows[0],decision:'duplicate'}]},{...req,data:{...req.data,rows:[{...source,decision:'duplicate'}]}},space)).toThrow();
 });
 it('hint de datas é fechado, contextualizado e não aceita ordinais alheios, excluídos ou sem data futura',()=>{
  const payload={account_id:uuid,rows:[{ordinal:1,decision:'review',date:'2020-01-03'},{ordinal:2,decision:'exclude'}]};
  const hint={version:1,code:'IMPORT_FUTURE_ROWS',space_id:space,account_id:uuid,timezone:'Pacific/Kiritimati',as_of:'2020-01-02',ordinals:[1]};
  const error=(value:unknown)=>({details:'INVALID_INPUT',hint:JSON.stringify(value)});
  expect(readFutureDateProblem(error(hint),payload,space)).toEqual({asOf:hint.as_of,timezone:hint.timezone,ordinals:[1]});
  for(const changed of [{...hint,space_id:uuid},{...hint,account_id:space},{...hint,ordinals:[2]},{...hint,ordinals:[9]},{...hint,ordinals:[1,1]},{...hint,ordinals:['1']},{...hint,as_of:'2020-01-03'},{...hint,as_of:'2020-02-31'},{...hint,raw:'Não aceitar metadados arbitrários'}])expect(readFutureDateProblem(error(changed),payload,space)).toBeNull();
  expect(readFutureDateProblem({details:'INVALID_INPUT',hint:'inválido'},payload,space)).toBeNull();
 });
 it('recusa parser divergente e motivo indevido em linha financeira',()=>{
  expect(()=>readImportReceipt({...receipt,parser:'s3:1:ofx:102'},request,space)).toThrow();
  expect(()=>readImportReceipt({...receipt,rows:[{...receipt.rows[0],reason:'Motivo indevido'}]},request,space)).toThrow();
 });
 it('confere o motivo canônico integral de ignoradas e excluídas, inclusive Unicode',()=>{
  for(const decision of ['ignore','exclude']){
   const source={...row,decision,reason:'  Motivo 😀  '},approved={...source,date:decision==='exclude'?null:row.date,amount_minor:decision==='exclude'?null:row.amount_minor,description:decision==='exclude'?null:row.description,reason:'Motivo 😀',entry_id:null,line_id:null};
   const req={...request,data:{...request.data,rows:[source]}};
   expect(readImportReceipt({...receipt,rows:[approved]},req,space)).toBeTruthy();
   for(const reason of ['Outro motivo',null,17])expect(()=>readImportReceipt({...receipt,rows:[{...approved,reason}]},req,space)).toThrow();
  }
 });
 it('valida conteúdo, multiplicidade e vínculo além do UUID',()=>{
  expect(readImportReceipt(receipt,request,space)).toEqual(receipt);
  for(const rows of [[],[receipt.rows[0],receipt.rows[0]],[{...receipt.rows[0],amount_minor:'-4999'}],[{...receipt.rows[0],decision:'ignore'}]])expect(()=>readImportReceipt({...receipt,rows},request,space)).toThrow();
 });
});
