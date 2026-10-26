import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseOfx} from '../../packages/domain/src/imports.ts';
import {connect} from '../../scripts/local-db.mjs';

const day='2020-01-02';
const fixture=readFileSync('packages/domain/tests/fixtures/s3-extrato-ficticio.ofx','utf8');
const body=fixture.slice(fixture.indexOf('<OFX>')).trim();
const transaction=/<STMTTRN>[\s\S]*?<\/STMTTRN>/.exec(body)[0];
const field=(text,name,value)=>text.replace(new RegExp(`<${name}>[\\s\\S]*?</${name}>`),`<${name}>${value}</${name}>`);
const file=(version,ids)=>`<?xml version="1.0"?><?OFX VERSION="${version}"?>`+body.replace(transaction,ids.map(id=>field(transaction,'FITID',id)).join(''));
const hash=text=>createHash('sha256').update(text).digest('hex');

for(const version of ['203','230'])test(`S3 OFX ${version}: parser → claims distintos, equivalência, colisão, replay e desfazer com COMMIT`,async()=>{
 const db=await connect();const actor=randomUUID();
 async function asUser(){await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);}
 async function committed(fn){await db.query('begin');try{await asUser();const value=await fn();await db.query('commit');return value;}catch(error){await db.query('rollback');throw error;}}
 const preview=async data=>(await db.query('select public.preview_personal_import($1) v',[data])).rows[0].v;
 const confirm=async(data,id=randomUUID())=>(await db.query('select public.confirm_personal_import($1,$2) v',[id,data])).rows[0].v;
 const balance=async()=>(await db.query('select public.get_personal_account_snapshot() v')).rows[0].v.total_balance_minor;
 const undo=async(batch,id=randomUUID())=>(await db.query('select public.undo_personal_import($1,$2,$3,false) v',[id,batch,'Desfazer fictício de entidades'])).rows[0].v;
 try{
  await db.query('insert into auth.users(id) values($1)',[actor]);
  const f=await committed(async()=>(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) v',[randomUUID(),'Entidades fictícias','UTC','Ativo fictício','100000',day])).rows[0].v);
  function payload(text,decisions=null){
   const parsed=parseOfx(text);assert.ok(parsed.rows.every(row=>row.problem===null));
   return {version:1,account_id:f.first_asset_account_id,file_digest:hash(text),source_digest:hash(JSON.stringify([f.first_asset_account_id,parsed.source])),parser:parsed.parser,mapping:null,
    rows:parsed.rows.map((row,i)=>({ordinal:row.ordinal,decision:'expense',date:row.date,amount_minor:row.amount.toString(),description:row.description,external_id:row.externalId,entry_id:null,category_id:null,reason:null,distinct:true,...decisions?.[i]}))};
  }
  const text=file(version,['1','&amp;#49;']),initial=payload(text);
  assert.deepEqual(initial.rows.map(row=>row.external_id),['1','&#49;']);
  let prepared;const first=await committed(async()=>{prepared={...initial,snapshot:await preview(initial)};return confirm(prepared);});
  assert.equal(await committed(balance),'90000');
  assert.equal((await committed(()=>confirm(prepared,first.batch_id))).replayed,true);
  const claims=(await db.query('select external_id,active from public.import_claims where space_id=$1 order by external_id',[f.space_id])).rows;
  assert.deepEqual(claims,[{external_id:'&#49;',active:true},{external_id:'1',active:true}]);
  const decisions=first.rows.map(row=>({decision:'duplicate',entry_id:row.entry_id,distinct:false}));
  const equivalent=payload(file(version,['&#49;','&#38;#49;']),decisions);
  assert.equal(equivalent.source_digest,initial.source_digest);assert.notEqual(equivalent.file_digest,initial.file_digest);
  const second=await committed(async()=>{const snapshot=await preview(equivalent);assert.equal(snapshot.identities.length,2);return confirm({...equivalent,snapshot});});
  assert.equal(await committed(balance),'90000');
  const divergent=payload(file(version,['&#49;','&amp;#49;'])+'\n',decisions);divergent.rows[0].description='Outro conteúdo fictício';
  await assert.rejects(()=>committed(async()=>confirm({...divergent,snapshot:await preview(divergent)})),error=>error.detail==='IMPORT_IDENTITY_CONFLICT');
  assert.equal(await committed(balance),'90000');
  await committed(()=>undo(second.batch_id));assert.equal(await committed(balance),'90000');
  const undoId=randomUUID();await committed(()=>undo(first.batch_id,undoId));
  assert.equal(await committed(balance),'100000');await committed(()=>undo(first.batch_id,undoId));assert.equal(await committed(balance),'100000');
  const stored=(await db.query('select external_id,active from public.import_claims where space_id=$1 order by external_id',[f.space_id])).rows;
  assert.deepEqual(stored,[{external_id:'&#49;',active:false},{external_id:'1',active:false}]);
  const history=await committed(async()=>(await db.query('select public.get_personal_import($1) v',[first.batch_id])).rows[0].v);
  assert.equal(history.undone,true);assert.deepEqual(history.rows.map(row=>row.entry_id),first.rows.map(row=>row.entry_id));
  const again={...initial,reimport_of:first.batch_id};const recreated=await committed(async()=>confirm({...again,snapshot:await preview(again)}));
  assert.equal(await committed(balance),'90000');
  const original=recreated.rows[1].entry_id;
  const corrected=await committed(async()=>(await db.query('select public.correct_personal_movement($1,$2,$3,$4) v',[randomUUID(),original,'Correção fictícia com identidade literal',{version:1,kind:'expense',account_id:f.first_asset_account_id,destination_account_id:null,category_id:null,amount_minor:'5000',effective_on:day,description:'Substituto fictício'}])).rows[0].v);
  const observed=payload(file(version,['&#49;','&#38;#49;'])+'\n',[
   {decision:'duplicate',entry_id:recreated.rows[0].entry_id,distinct:false},
   {decision:'link',entry_id:corrected.replacement_entry_id,distinct:false}]);
  const linked=await committed(async()=>confirm({...observed,snapshot:await preview(observed)}));
  assert.equal(linked.rows[1].reconciled_from_entry_id,original);assert.equal(await committed(balance),'90000');
  assert.equal((await db.query('select count(*) from public.import_claim_reconciliations x join public.import_rows r on r.id=x.row_id where r.batch_id=$1',[linked.batch_id])).rows[0].count,'1');
  await committed(()=>undo(linked.batch_id));assert.equal(await committed(balance),'90000');
  const historical=payload(file(version,['&amp;#49;'])+'\n\n');
  await assert.rejects(()=>committed(async()=>confirm({...historical,snapshot:await preview(historical)})),error=>error.detail==='IMPORT_IDENTITY_CONFLICT');
  const oldReceipt=await committed(async()=>(await db.query('select public.get_personal_import($1) v',[recreated.batch_id])).rows[0].v);
  assert.equal(oldReceipt.rows[1].entry_id,original);assert.equal(await committed(balance),'90000');
 }finally{await db.query('rollback');await db.end();}
});

test('S3 XML: identidade literal após pagamento S2 substituído, reconciliação auditável e histórico inativo com COMMIT',async()=>{
 const db=await connect(),actor=randomUUID();
 async function committed(fn){await db.query('begin');try{await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);const result=await fn();await db.query('commit');return result;}catch(error){await db.query('rollback');throw error;}}
 const rpc=async(name,args,placeholders=args.map((_,i)=>'$'+(i+1)).join(','))=>(await db.query(`select public.${name}(${placeholders}) v`,args)).rows[0].v;
 const balance=async()=>(await rpc('get_personal_account_snapshot',[])).total_balance_minor;
 try{
  await db.query('insert into auth.users(id) values($1)',[actor]);
  const f=await committed(()=>rpc('complete_personal_onboarding',[randomUUID(),'Entidades S2 fictícias','UTC','Ativo fictício','100000',day]));
  const card=(await committed(()=>rpc('mutate_personal_card',[randomUUID(),null,'0','create',{name:'Cartão fictício de entidades',closing_day:10,due_day:17}]))).card_id;
  await committed(()=>rpc('mutate_personal_card',[randomUUID(),card,'1','purchase',{amount_minor:'30000',effective_on:day,description:'Compra fictícia'}]));
  const invoice=(await committed(()=>rpc('get_personal_cards',[day,day],'p_as_of=>$1,p_from=>$2'))).cards[0].agenda.invoices[0].id;
  const paymentBody={amount_minor:'15000',effective_on:day,description:'Pagamento fictício',invoice_id:invoice,account_id:f.first_asset_account_id};
  const payment=await committed(()=>rpc('mutate_personal_card',[randomUUID(),card,'2','payment',paymentBody]));
  const original=(await db.query('select entry_id from public.card_transactions where id=$1',[payment.transaction_id])).rows[0].entry_id;
  function payload(id,entry,suffix=''){
   const text=file('230',[id]).replace('-50.00','-150.00')+suffix,parsed=parseOfx(text),row=parsed.rows[0];assert.equal(row.externalId,'&#49;');assert.equal(row.problem,null);
   return {version:1,account_id:f.first_asset_account_id,file_digest:hash(text),source_digest:hash(JSON.stringify([f.first_asset_account_id,parsed.source])),parser:parsed.parser,mapping:null,
    rows:[{ordinal:1,decision:'link',date:row.date,amount_minor:row.amount.toString(),description:row.description,external_id:row.externalId,entry_id:entry,category_id:null,reason:null,distinct:false}]};
  }
  async function confirm(data){return committed(async()=>rpc('confirm_personal_import',[randomUUID(),{...data,snapshot:await rpc('preview_personal_import',[data])}]));}
  const first=await confirm(payload('&amp;#49;',original));
  const corrected=await committed(()=>rpc('mutate_personal_card',[randomUUID(),card,'3','correct',{transaction_id:payment.transaction_id,reason:'Substituir fictício',replacement:{kind:'payment',...paymentBody}}]));
  const target=(await db.query('select entry_id from public.card_transactions where id=$1',[corrected.transaction_id])).rows[0].entry_id;
  const linked=await confirm(payload('&#38;#49;',target));assert.equal(linked.rows[0].reconciled_from_entry_id,original);assert.equal(await committed(balance),'85000');
  assert.equal((await db.query('select count(*) from public.import_claim_reconciliations x join public.import_rows r on r.id=x.row_id where r.batch_id=$1',[linked.batch_id])).rows[0].count,'1');
  const claims=(await db.query('select c.external_id,c.active from public.import_claims c join public.import_rows r on r.id=c.row_id where r.batch_id in($1,$2) order by c.active',[first.batch_id,linked.batch_id])).rows;
  assert.deepEqual(claims,[{external_id:'&#49;',active:false},{external_id:'&#49;',active:true}]);
  await committed(()=>rpc('undo_personal_import',[randomUUID(),linked.batch_id,'Desfazer somente vínculo fictício',false]));assert.equal(await committed(balance),'85000');
  const create=payload('&#38;#49;',null,'\n');create.rows[0]={...create.rows[0],decision:'expense',distinct:true};
  await assert.rejects(()=>confirm(create),error=>error.detail==='IMPORT_IDENTITY_CONFLICT');
  assert.equal((await committed(()=>rpc('get_personal_import',[first.batch_id]))).rows[0].entry_id,original);assert.equal(await committed(balance),'85000');
 }finally{await db.query('rollback');await db.end();}
});

test('S3 XML: limites decodificados → exclusão mínima e validação server-side, COMMIT sem dados brutos',async()=>{
 const db=await connect();const actor=randomUUID();
 try{
  await db.query('begin');await db.query('insert into auth.users(id) values($1)',[actor]);await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);
  const f=(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) v',[randomUUID(),'Exclusão fictícia','UTC','Ativo fictício','100000',day])).rows[0].v;
  const text=file('230',['&#233;'.repeat(301),'válido']),parsed=parseOfx(text);assert.match(parsed.rows[0].problem,/300/);assert.equal(parsed.rows[1].problem,null);
  const rows=parsed.rows.map(row=>({ordinal:row.ordinal,decision:'expense',date:row.date,amount_minor:row.amount.toString(),description:row.description,external_id:row.externalId,entry_id:null,category_id:null,reason:null,distinct:true}));
  const data={version:1,account_id:f.first_asset_account_id,file_digest:hash(text),source_digest:hash(JSON.stringify([f.first_asset_account_id,parsed.source])),parser:parsed.parser,mapping:null,rows};
  await db.query('savepoint invalid');await assert.rejects(()=>db.query('select public.preview_personal_import($1)',[data]),error=>error.detail==='INVALID_INPUT');await db.query('rollback to savepoint invalid');
  data.rows[0]={ordinal:1,decision:'exclude',reason:'Identificador inválido fictício'};
  const snapshot=(await db.query('select public.preview_personal_import($1) v',[data])).rows[0].v;
  const receipt=(await db.query('select public.confirm_personal_import($1,$2) v',[randomUUID(),{...data,snapshot}])).rows[0].v;
  await db.query('commit');
  const batch=(await db.query('select request_payload from public.import_batches where id=$1',[receipt.batch_id])).rows[0].request_payload;
  assert.deepEqual(batch.rows[0],data.rows[0]);assert.equal(JSON.stringify({batch,receipt}).includes('é'.repeat(301)),false);
  assert.equal(receipt.rows[0].entry_id,null);assert.equal(receipt.rows[0].description,null);
  const claims=(await db.query('select external_id from public.import_claims where space_id=$1',[f.space_id])).rows;assert.deepEqual(claims,[{external_id:'válido'}]);
  await db.query('begin');await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);
  assert.equal((await db.query('select public.get_personal_account_snapshot() v')).rows[0].v.total_balance_minor,'95000');await db.query('commit');
 }finally{await db.query('rollback');await db.end();}
});
