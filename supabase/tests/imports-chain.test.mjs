import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';

const day='2020-01-02';
async function tx(db,actor,fn){await db.query('begin');try{if(actor){await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);}const result=await fn();await db.query('commit');return result;}catch(error){await db.query('rollback');throw error;}}
async function fixture(db){const actor=randomUUID();await tx(db,null,()=>db.query('insert into auth.users(id) values($1)',[actor]));return {actor,...await tx(db,actor,async()=>(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) v',[randomUUID(),'Cadeia fictícia','UTC','Ativo fictício','100000',day])).rows[0].v)};}
const row=(extra={})=>({ordinal:1,decision:'expense',date:day,amount_minor:'-5000',description:'Fato bancário fictício',external_id:'FITID-CADEIA',entry_id:null,category_id:null,reason:null,distinct:false,...extra});
const data=(f,r=row(),extra={})=>({version:1,account_id:f.first_asset_account_id,file_digest:randomBytes(32).toString('hex'),source_digest:'b'.repeat(64),parser:'s3:1:ofx:102',mapping:null,rows:[r],...extra});
const preview=async(db,d)=>(await db.query('select public.preview_personal_import($1) v',[d])).rows[0].v;
const confirm=async(db,d,id=randomUUID())=>(await db.query('select public.confirm_personal_import($1,$2) v',[id,d])).rows[0].v;
async function post(db,f,d,id){return tx(db,f.actor,async()=>confirm(db,{...d,snapshot:await preview(db,d)},id));}
const balance=async(db,f)=>tx(db,f.actor,async()=>(await db.query('select public.get_personal_account_snapshot() v')).rows[0].v.total_balance_minor);
async function correction(db,f,entry,replacement={}){return tx(db,f.actor,async()=>(await db.query('select public.correct_personal_movement($1,$2,$3,$4) v',[randomUUID(),entry,'Correção fictícia',replacement===null?null:{version:1,kind:'expense',account_id:f.first_asset_account_id,destination_account_id:null,category_id:null,amount_minor:'5000',effective_on:day,description:'Descrição manual corrigida',...replacement}])).rows[0].v);}
const undo=async(db,f,batch,id=randomUUID())=>tx(db,f.actor,async()=>(await db.query('select public.undo_personal_import($1,$2,$3,false) v',[id,batch,'Desfazer vínculo fictício'])).rows[0].v);
const conflict=(call,detail='IMPORT_IDENTITY_CONFLICT')=>assert.rejects(call,error=>error.detail===detail);

test('S3 cadeia ativa: FITID importado, correção, link explícito e COMMIT sem nova postagem',async()=>{
 const db=await connect();try{
  const f=await fixture(db),original=await post(db,f,data(f));
  const corrected=await correction(db,f,original.rows[0].entry_id),target=corrected.replacement_entry_id;
  const historyBefore=(await db.query("select to_jsonb(c)-'active' value from public.import_claims c where c.space_id=$1",[f.space_id])).rows[0].value;
  const moneyBefore=(await db.query('select jsonb_agg(to_jsonb(e) order by e.id) entries from public.journal_entries e where space_id=$1',[f.space_id])).rows[0].entries;
  assert.equal(await balance(db,f),'95000');
  await conflict(()=>post(db,f,data(f,row({distinct:true}))));
  const d=data(f,row({decision:'link',entry_id:target}));
  const linked=await post(db,f,d); // A real COMMIT must run every deferred trigger.
  assert.equal(linked.rows[0].entry_id,target);assert.equal(await balance(db,f),'95000');
  assert.equal(linked.rows[0].reconciled_from_entry_id,original.rows[0].entry_id);
  const claims=(await db.query('select c.*,r.entry_id from public.import_claims c join public.import_rows r on r.id=c.row_id where c.space_id=$1 order by c.active',[f.space_id])).rows;
  assert.equal(claims.length,2);assert.equal(claims[0].active,false);assert.equal(claims[0].entry_id,original.rows[0].entry_id);assert.equal(claims[1].active,true);assert.equal(claims[1].entry_id,target);
  assert.deepEqual((await db.query("select to_jsonb(c)-'active' value from public.import_claims c where c.row_id=$1",[claims[0].row_id])).rows[0].value,historyBefore);
  assert.deepEqual((await db.query('select jsonb_agg(to_jsonb(e) order by e.id) entries from public.journal_entries e where space_id=$1',[f.space_id])).rows[0].entries,moneyBefore);
  const event=(await db.query('select * from public.import_claim_reconciliations where space_id=$1',[f.space_id])).rows[0];assert.equal(event.previous_row_id,claims[0].row_id);assert.equal(event.row_id,claims[1].row_id);assert.equal(event.created_by,f.actor);
  const old=await tx(db,f.actor,async()=>(await db.query('select public.get_personal_import($1) v',[original.batch_id])).rows[0].v);
  assert.equal(old.rows[0].entry_id,original.rows[0].entry_id);
 }finally{await db.end();}
});

test('S3 cadeia: três substituições, observações repetidas, unicidade, desfazer inverso e replay',async()=>{
 const db=await connect();try{
  const f=await fixture(db),initial=data(f),original=await post(db,f,initial);let current=original.rows[0].entry_id;const links=[];
  for(let i=0;i<3;i++){
   current=(await correction(db,f,current)).replacement_entry_id;
   const arbitrary=await tx(db,f.actor,async()=>(await db.query('select public.post_personal_movement($1,$2,$3,null,$4,$5,$6,null) v',[randomUUID(),'expense',f.first_asset_account_id,'5000',day,'Arbitrário fictício'])).rows[0].v.entry_id);
   await conflict(()=>post(db,f,data(f,row({decision:'link',entry_id:arbitrary}))));
   await conflict(()=>post(db,f,data(f,row({decision:'duplicate',entry_id:current}))));
   const d=data(f,row({decision:'link',entry_id:current})),linked=await post(db,f,d);links.push(linked);
   const duplicate=await post(db,f,data(f,row({decision:'duplicate',entry_id:current})));
   assert.equal(duplicate.rows[0].entry_id,current);await conflict(()=>undo(db,f,linked.batch_id),'IMPORT_DEPENDENCY_CONFLICT');await undo(db,f,duplicate.batch_id);
   await conflict(()=>post(db,f,data(f,row({decision:'link',entry_id:current,external_id:'OUTRO-FITID'}))));
   await conflict(()=>post(db,f,data(f,row({decision:'duplicate',entry_id:current,description:'Banco divergente'}))));
   const saved=await tx(db,f.actor,async()=>({...d,snapshot:(await db.query('select request_payload from public.import_batches where id=$1',[linked.batch_id])).rows[0].request_payload.snapshot}));
   const replay=await tx(db,f.actor,()=>confirm(db,saved,linked.batch_id));assert.equal(replay.replayed,true);assert.deepEqual(replay.rows,linked.rows);
   await conflict(()=>tx(db,f.actor,()=>confirm(db,{...saved,file_digest:'f'.repeat(64)},linked.batch_id)),'IDEMPOTENCY_CONFLICT');
  }
  await conflict(()=>undo(db,f,original.batch_id),'IMPORT_DEPENDENCY_CONFLICT');
  await conflict(()=>undo(db,f,links[0].batch_id),'IMPORT_DEPENDENCY_CONFLICT');
  for(const linked of [...links].reverse()){const id=randomUUID(),undone=await undo(db,f,linked.batch_id,id);assert.deepEqual(undone.effects,[]);assert.equal((await undo(db,f,linked.batch_id,id)).replayed,true);}
  await conflict(()=>post(db,f,data(f,row({distinct:true}))));
  assert.equal((await db.query('select count(*) n from public.import_claims where space_id=$1 and active',[f.space_id])).rows[0].n,'0');
  // Reconciliation was undone; the effective money remains protected by history.
  const reimport={...initial,file_digest:(await db.query('select file_digest from public.import_batches where id=$1',[links[2].batch_id])).rows[0].file_digest};
  const relink=await post(db,f,{...reimport,reimport_of:links[2].batch_id,rows:[row({decision:'link',entry_id:current})]});assert.equal(relink.rows[0].entry_id,current);
  const saved=(await db.query('select request_payload from public.import_batches where id=$1',[original.batch_id])).rows[0].request_payload;
  const old=await tx(db,f.actor,()=>confirm(db,saved,original.batch_id));assert.equal(old.replayed,true);assert.equal(old.rows[0].entry_id,original.rows[0].entry_id);
 }finally{await db.end();}
});

for(const corrected of [false,true])test(`S3 cadeia inativa: CSV → OFX → desfazer, original ${corrected?'corrigido':'efetivo'}, COMMIT`,async()=>{
 const db=await connect();try{
  const f=await fixture(db),csv=await post(db,f,data(f,row({external_id:null}),{source_digest:null,parser:'s3:1:csv'}));let target=csv.rows[0].entry_id;
  const observed=await post(db,f,data(f,row({decision:'duplicate',entry_id:target})));await undo(db,f,observed.batch_id);
  if(corrected)target=(await correction(db,f,target)).replacement_entry_id;
  await conflict(()=>post(db,f,data(f,row({distinct:true}))));
  const linked=await post(db,f,data(f,row({decision:'link',entry_id:target})));assert.equal(await balance(db,f),'95000');
  const undone=await undo(db,f,linked.batch_id);assert.deepEqual(undone.effects,[]);assert.equal(await balance(db,f),'95000');
 }finally{await db.end();}
});

for(const kind of ['income','opening','transfer'])test(`S3 cadeia ${kind}: partida bancária própria, substituto explícito e nenhum novo dinheiro`,async()=>{
 const db=await connect();try{
  const f=await fixture(db);let entry,amount='5000',destination=null;
  if(kind==='opening'){entry=(await db.query("select id from public.journal_entries where space_id=$1 and kind='opening'",[f.space_id])).rows[0].id;amount='100000';}
  else{
   if(kind==='transfer'){destination=await tx(db,f.actor,async()=>(await db.query('select public.create_personal_asset_account($1,$2,$3,$4) v',[randomUUID(),'Destino fictício','0',day])).rows[0].v.account_id);amount='-5000';}
   entry=await tx(db,f.actor,async()=>(await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,null) v',[randomUUID(),kind,f.first_asset_account_id,destination,'5000',day,'Manual fictício'])).rows[0].v.entry_id);
  }
  const bank=row({decision:'link',entry_id:entry,amount_minor:amount});const first=await post(db,f,data(f,bank)),before=await balance(db,f);
  const target=(await correction(db,f,entry,{kind,destination_account_id:destination,amount_minor:kind==='opening'?'100000':'5000'})).replacement_entry_id;
  const linked=await post(db,f,data(f,{...bank,entry_id:target}));assert.equal(linked.rows[0].reconciled_from_entry_id,entry);assert.equal(await balance(db,f),before);
  if(kind==='transfer'){
   const other=await post(db,f,data(f,row({decision:'link',entry_id:target,amount_minor:'5000'}),{account_id:destination}));assert.equal(other.rows[0].entry_id,target);
   assert.equal((await db.query('select count(*) n from public.import_claims where space_id=$1 and active',[f.space_id])).rows[0].n,'2');
  }
  await conflict(()=>undo(db,f,first.batch_id),'IMPORT_DEPENDENCY_CONFLICT');assert.deepEqual((await undo(db,f,linked.batch_id)).effects,[]);assert.equal(await balance(db,f),before);
 }finally{await db.end();}
});

for(const difference of ['account','date','amount','sign'])test(`S3 cadeia incompatível ${difference}: não muda fato bancário; correção posterior compatível libera link`,async()=>{
 const db=await connect();try{
  const f=await fixture(db),first=await post(db,f,data(f));const patch={};
  if(difference==='account')patch.account_id=await tx(db,f.actor,async()=>(await db.query('select public.create_personal_asset_account($1,$2,$3,$4) v',[randomUUID(),'Outra fictícia','0',day])).rows[0].v.account_id);
  if(difference==='date')patch.effective_on='2020-01-03';if(difference==='amount')patch.amount_minor='4000';if(difference==='sign')patch.kind='income';
  const target=(await correction(db,f,first.rows[0].entry_id,patch)).replacement_entry_id;
  await conflict(()=>post(db,f,data(f,row({decision:'link',entry_id:target}))),'RESOURCE_NOT_AVAILABLE');
  await conflict(()=>post(db,f,data(f,row({distinct:true}))));
  const recovered=(await correction(db,f,target)).replacement_entry_id;
  const linked=await post(db,f,data(f,row({decision:'link',entry_id:recovered})));assert.equal(linked.rows[0].entry_id,recovered);assert.equal(await balance(db,f),'95000');
 }finally{await db.end();}
});

test('S3 cadeia neutralizada: sem descendente, nenhuma decisão contorna FITID; snapshot antigo não escolhe substituto',async()=>{
 const db=await connect();try{
  const f=await fixture(db),first=await post(db,f,data(f)),target=(await correction(db,f,first.rows[0].entry_id)).replacement_entry_id;
  const d=data(f,row({decision:'link',entry_id:target})),stale=await tx(db,f.actor,async()=>({...d,snapshot:await preview(db,d)}));
  const next=(await correction(db,f,target)).replacement_entry_id;
  await conflict(()=>tx(db,f.actor,()=>confirm(db,stale)),'IMPORT_REVIEW_CONFLICT');
  await conflict(()=>post(db,f,data(f,row({decision:'link',entry_id:target}))));
  await correction(db,f,next,null);
  const p=await tx(db,f.actor,()=>preview(db,data(f)));assert.equal(p.identities[0].corrected,true);assert.deepEqual(p.identities[0].effective_entry_ids,[]);
  for(const decision of ['expense','income','link','duplicate','ignore'])await conflict(()=>post(db,f,data(f,row({decision,entry_id:['link','duplicate'].includes(decision)?next:null,amount_minor:decision==='income'?'5000':'-5000',reason:decision==='ignore'?'Ignorar fictício':null,distinct:['expense','income'].includes(decision)}))));
  const excluded=await post(db,f,data(f,{ordinal:1,decision:'exclude',reason:'Arquivo inválido fictício'}));assert.equal(excluded.rows[0].entry_id,null);assert.equal(await balance(db,f),'100000');
 }finally{await db.end();}
});

for(const inactive of [false,true])test(`S3 cadeia S2: pagamento ${inactive?'inativo':'ativo'}, substituição, COMMIT, desfazer e neutralização`,async()=>{
 const db=await connect();try{
  const f=await fixture(db);
  const card=await tx(db,f.actor,async()=>(await db.query('select public.mutate_personal_card($1,null,$2,$3,$4) v',[randomUUID(),'0','create',{name:'Cartão fictício da cadeia',closing_day:10,due_day:17}])).rows[0].v.card_id);
  const mutate=(revision,action,body)=>tx(db,f.actor,async()=>(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) v',[randomUUID(),card,String(revision),action,body])).rows[0].v);
  await mutate(1,'purchase',{amount_minor:'30000',effective_on:day,description:'Compra fictícia'});
  const invoice=await tx(db,f.actor,async()=>(await db.query('select public.get_personal_cards(p_as_of=>$1,p_from=>$1) v',[day])).rows[0].v.cards[0].agenda.invoices[0].id);
  const body={amount_minor:'15000',effective_on:day,description:'Pagamento fictício',invoice_id:invoice,account_id:f.first_asset_account_id};
  const payment=await mutate(2,'payment',body),entry=(await db.query('select entry_id from public.card_transactions where id=$1',[payment.transaction_id])).rows[0].entry_id;
  const first=await post(db,f,data(f,row({decision:'link',entry_id:entry,amount_minor:'-15000'})));if(inactive)await undo(db,f,first.batch_id);
  const corrected=await mutate(3,'correct',{transaction_id:payment.transaction_id,reason:'Substituir fictício',replacement:{kind:'payment',...body}});
  const target=(await db.query('select entry_id from public.card_transactions where id=$1',[corrected.transaction_id])).rows[0].entry_id;
  await conflict(()=>post(db,f,data(f,row({amount_minor:'-15000',distinct:true}))));
  const linked=await post(db,f,data(f,row({decision:'link',entry_id:target,amount_minor:'-15000'})));assert.equal(linked.rows[0].reconciled_from_entry_id,entry);assert.equal(await balance(db,f),'85000');
  assert.deepEqual((await undo(db,f,linked.batch_id)).effects,[]);assert.equal(await balance(db,f),'85000');
  await conflict(()=>post(db,f,data(f,row({amount_minor:'-15000',distinct:true}))));
  await mutate(4,'correct',{transaction_id:corrected.transaction_id,reason:'Neutralizar fictício',replacement:null});assert.equal(await balance(db,f),'100000');
  if(!inactive)await undo(db,f,first.batch_id);
  assert.equal((await db.query('select count(*) n from public.import_claims where space_id=$1 and active',[f.space_id])).rows[0].n,'0');
 }finally{await db.end();}
});

for(const malformed of ['missing','source'])test(`S3 cadeia: guardas diferidas recusam claim ${malformed}; nenhum efeito parcial no COMMIT`,async()=>{
 const db=await connect();try{
  const f=await fixture(db),first=await post(db,f,data(f)),target=(await correction(db,f,first.rows[0].entry_id)).replacement_entry_id;
  const prior=(await db.query('select row_id from public.import_claims where space_id=$1 and active',[f.space_id])).rows[0].row_id;
  const batch=randomUUID(),nextRow=randomUUID();
  await assert.rejects(tx(db,null,async()=>{
   const raw=data(f,row({decision:'link',entry_id:target}));
   await db.query('insert into public.import_batches(id,space_id,account_id,request_payload,file_digest,parser,source_digest,created_by) values($1,$2,$3,$4,$5,$6,$7,$8)',[batch,f.space_id,f.first_asset_account_id,raw,raw.file_digest,raw.parser,raw.source_digest,f.actor]);
   const line=(await db.query('select id from public.journal_lines where entry_id=$1 and account_id=$2',[target,f.first_asset_account_id])).rows[0].id;
   await db.query('insert into public.import_rows(id,space_id,batch_id,ordinal,decision,effective_on,amount_minor,description,external_id,entry_id,line_id) values($1,$2,$3,1,$4,$5,$6,$7,$8,$9,$10)',[nextRow,f.space_id,batch,'link',day,'-5000','Fato bancário fictício','FITID-CADEIA',target,line]);
   await db.query('insert into public.import_claim_reconciliations(space_id,row_id,previous_row_id,created_by) values($1,$2,$3,$4)',[f.space_id,nextRow,prior,f.actor]);
   await db.query('update public.import_claims set active=false where row_id=$1',[prior]);
   if(malformed==='source')await db.query('insert into public.import_claims(space_id,row_id,account_id,source_digest,external_id,line_id) values($1,$2,$3,$4,$5,$6)',[f.space_id,nextRow,f.first_asset_account_id,'c'.repeat(64),'FITID-CADEIA',line]);
   // Missing or inconsistent projection: both must fail at real COMMIT.
  }),error=>error.code==='23514'&&error.detail==='IMPORT_INTEGRITY_ERROR'&&(malformed!=='source'||error.message==='Transição de identidade inconsistente'));
  assert.equal((await db.query('select count(*) n from public.import_batches where id=$1',[batch])).rows[0].n,'0');
  assert.equal((await db.query('select active from public.import_claims where row_id=$1',[prior])).rows[0].active,true);assert.equal(await balance(db,f),'95000');
  const linked=await post(db,f,data(f,row({decision:'link',entry_id:target})));assert.equal(linked.rows[0].entry_id,target);
 }finally{await db.end();}
});

test('S3 cadeia: RLS A/B/anon, autoria, imutabilidade e helpers privados',async()=>{
 const db=await connect();try{
  const a=await fixture(db),b=await fixture(db),first=await post(db,a,data(a)),target=(await correction(db,a,first.rows[0].entry_id)).replacement_entry_id;
  await post(db,a,data(a,row({decision:'link',entry_id:target})));
  assert.equal(await tx(db,a.actor,async()=>(await db.query('select count(*) n from public.import_claim_reconciliations')).rows[0].n),'1');
  assert.equal(await tx(db,b.actor,async()=>(await db.query('select count(*) n from public.import_claim_reconciliations')).rows[0].n),'0');
  await assert.rejects(tx(db,null,async()=>{await db.query('set local role anon');await db.query('select * from public.import_claim_reconciliations');}),{code:'42501'});
  await assert.rejects(tx(db,a.actor,()=>db.query('delete from public.import_claim_reconciliations where space_id=$1',[a.space_id])),{code:'42501'});
  await assert.rejects(tx(db,null,()=>db.query('delete from public.import_claim_reconciliations where space_id=$1',[a.space_id])),{code:'23514'});
  await assert.rejects(tx(db,a.actor,()=>db.query('select private.import_entry_lineage($1,$2)',[a.space_id,target])),{code:'42501'});
  await conflict(()=>post(db,b,data(b,row({decision:'link',entry_id:target}))),'IMPORT_DEPENDENCY_CONFLICT');
 }finally{await db.end();}
});

for(const operation of ['correction','classification','undo','archive','link'])for(const first of ['other','reconciliation'])test(`S3 cadeia concorrente: ${operation}, ${first} primeiro, locks reais e COMMIT`,async()=>{
 const setup=await connect();let f,owner,target,category,payload;
 try{
  f=await fixture(setup);const manual=await post(setup,f,data(f,row({external_id:null}),{source_digest:null,parser:'s3:1:csv'}));
  owner=await post(setup,f,data(f,row({decision:'link',entry_id:manual.rows[0].entry_id})));
  target=(await correction(setup,f,manual.rows[0].entry_id)).replacement_entry_id;
  category=await tx(setup,f.actor,async()=>(await setup.query('select public.create_personal_category($1,$2,$3) v',[randomUUID(),'expense','Categoria fictícia da cadeia'])).rows[0].v.category_id);
  const d=data(f,row({decision:'link',entry_id:target}));payload=await tx(setup,f.actor,async()=>({...d,snapshot:await preview(setup,d)}));
 }finally{await setup.end();}
 const a=await connect(),b=await connect();
 async function begin(db){await db.query('begin');await db.query("set local statement_timeout='8s'");await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[f.actor]);}
 async function other(db){
  if(operation==='correction')return db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),target,'Neutralizar fictício']);
  if(operation==='classification')return db.query('select public.classify_personal_movement($1,$2,$3,$4,$5)',[randomUUID(),target,category,'1','Reclassificar fictício']);
  if(operation==='undo')return db.query('select public.undo_personal_import($1,$2,$3,false)',[randomUUID(),owner.batch_id,'Desfazer fictício']);
  if(operation==='archive'){await db.query('reset role');return db.query('update public.accounts set archived_at=now() where id=$1',[f.first_asset_account_id]);}
  return confirm(db,{...payload,file_digest:randomBytes(32).toString('hex')});
 }
 try{
  const pid=(await b.query('select pg_backend_pid() pid')).rows[0].pid;
  await begin(a);await (first==='other'?other(a):confirm(a,payload));await a.query('reset role');
  await begin(b);const pending=(first==='other'?confirm(b,payload):other(b)).then(async value=>{await b.query('commit');return {value};},async error=>{await b.query('rollback');return {error};});
  let waiting=false;for(let i=0;i<50;i++){waiting=(await a.query("select wait_event_type='Lock' waiting from pg_stat_activity where pid=$1",[pid])).rows[0]?.waiting;if(waiting)break;await new Promise(resolve=>setTimeout(resolve,20));}
  assert.equal(waiting,true,'Espera no lock real compartilhado pelos fluxos');await a.query('commit');const result=await pending;
  if(first==='other')assert.equal(result.error?.detail,operation==='archive'?'RESOURCE_NOT_AVAILABLE':'IMPORT_REVIEW_CONFLICT');
  else if(operation==='undo')assert.equal(result.error?.detail,'IMPORT_DEPENDENCY_CONFLICT');
  else if(operation==='link')assert.equal(result.error?.detail,'IMPORT_REVIEW_CONFLICT');
  else assert.equal(result.error,undefined);
  assert.equal(await balance(a,f),operation==='correction'?'100000':'95000');
  const active=(await a.query('select count(*) n from public.import_claims where space_id=$1 and source_digest=$2 and active',[f.space_id,'b'.repeat(64)])).rows[0].n;
  assert.equal(active,operation==='undo'&&first==='other'?'0':'1');
 }finally{await a.query('rollback');await b.query('rollback');await a.end();await b.end();}
});

test('S3 cadeia: original efetivo, duas fontes e mesma partida; identidade diferente na mesma fonte é recusada',async()=>{
 const db=await connect();try{
  const f=await fixture(db),first=await post(db,f,data(f)),entry=first.rows[0].entry_id;
  const observed=await post(db,f,data(f,row({decision:'duplicate',entry_id:entry})));assert.equal(observed.rows[0].entry_id,entry);
  await conflict(()=>post(db,f,data(f,row({decision:'link',entry_id:entry}))));
  await conflict(()=>post(db,f,data(f,row({decision:'link',entry_id:entry,external_id:'OUTRO-FITID'}))));
  const other=await post(db,f,data(f,row({decision:'link',entry_id:entry}),{source_digest:'d'.repeat(64)}));assert.equal(other.rows[0].entry_id,entry);
  assert.equal((await db.query('select count(*) n from public.import_claims where space_id=$1 and active',[f.space_id])).rows[0].n,'2');assert.equal(await balance(db,f),'95000');
  await conflict(()=>undo(db,f,first.batch_id),'IMPORT_DEPENDENCY_CONFLICT');await undo(db,f,observed.batch_id);await undo(db,f,other.batch_id);
  const proofs=(await db.query('select count(*) n from private.import_date_validation_cache where space_id=$1',[f.space_id])).rows[0].n;
  const previewUndo=await tx(db,f.actor,async()=>(await db.query('select public.undo_personal_import($1,$2,$3,true) v',[randomUUID(),first.batch_id,'Prévia fictícia'])).rows[0].v);
  assert.equal(previewUndo.preview,true);assert.equal((await db.query('select count(*) n from private.import_date_validation_cache where space_id=$1',[f.space_id])).rows[0].n,proofs);assert.equal(await balance(db,f),'95000');
  await undo(db,f,first.batch_id);assert.equal(await balance(db,f),'100000');
 }finally{await db.end();}
});

test('S3 cadeia: observação anterior à correção continua dependente do claim supersedido',async()=>{
 const db=await connect();try{
  const f=await fixture(db),manual=await post(db,f,data(f,row({external_id:null}),{source_digest:null,parser:'s3:1:csv'})),entry=manual.rows[0].entry_id;
  const owner=await post(db,f,data(f,row({decision:'link',entry_id:entry}))),observation=await post(db,f,data(f,row({decision:'duplicate',entry_id:entry})));
  const target=(await correction(db,f,entry)).replacement_entry_id;
  const linked=await post(db,f,data(f,row({decision:'link',entry_id:target})));await undo(db,f,linked.batch_id);
  // Its projection is inactive, but the old observation still depends on its history.
  await conflict(()=>undo(db,f,owner.batch_id),'IMPORT_DEPENDENCY_CONFLICT');
  await undo(db,f,observation.batch_id);await undo(db,f,owner.batch_id);
  await conflict(()=>post(db,f,data(f,row({distinct:true}))));assert.equal(await balance(db,f),'95000');
 }finally{await db.end();}
});

test('S3 snapshot: planos de consulta distintos não mudam ordem das identidades nem recusam observação legítima',async()=>{
 const setup=await connect();let f,payload,before;
 try{
  f=await fixture(setup);const rows=[7,2,9,1,4].map((value,i)=>row({ordinal:i+1,amount_minor:String(-1000-i),external_id:'PLANO-FICTICIO-'+value}));
  const original=await post(setup,f,data(f,rows[0],{rows}));before=await balance(setup,f);
  payload=data(f,rows[0],{rows:rows.map((r,i)=>({...r,decision:'duplicate',entry_id:original.rows[i].entry_id}))});
 }finally{await setup.end();}
 const a=await connect(),b=await connect();try{
  for(const db of [a,b]){await db.query('begin');await db.query("set local statement_timeout='8s'");await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[f.actor]);}
  await a.query('set local enable_seqscan=off');await a.query('set local enable_bitmapscan=off');await a.query('set local enable_hashjoin=off');await a.query('set local enable_mergejoin=off');
  await b.query('set local enable_indexscan=off');await b.query('set local enable_bitmapscan=off');
  const left=await preview(a,payload),right=await preview(b,payload),canonical=snapshot=>({...snapshot,identities:[...snapshot.identities].sort((x,y)=>x.external_id.localeCompare(y.external_id))});
  assert.deepEqual(canonical(left),canonical(right),'Mesmo conjunto financeiro, nenhuma mutação entre consultas');
  assert.deepEqual(left,right,'Snapshot de identidades deve ser determinístico independentemente do plano');await a.query('commit');
  const receipt=await confirm(b,{...payload,snapshot:left});await b.query('commit');assert.equal(receipt.rows.length,5);assert.equal(await balance(a,f),before);
 }finally{await a.query('rollback');await b.query('rollback');await a.end();await b.end();}
});
