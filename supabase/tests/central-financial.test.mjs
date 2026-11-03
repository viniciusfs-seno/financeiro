import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID,createHash} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,bank,addition} from './helpers/recurrence.mjs';
import {centralCreate,centralView,centralCommand,centralPrepare,centralExecute,createData,json} from './helpers/central.mjs';
const reason='Decisão explícita fictícia';
async function digest(db,f,tables){const rows=[];for(const table of tables)rows.push((await db.query(`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]') v from ${table} t where space_id=$1`,[f.space])).rows[0].v);return createHash('sha256').update(JSON.stringify(rows)).digest('hex');}
const financial=(db,f)=>digest(db,f,['public.journal_entries','public.journal_lines','public.card_transactions','public.card_operations']);
async function setup(db,split=false){const f=await fixture(db);let revision=0;
 const cc=(action,data)=>tx(db,f.user,async()=>(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),f.card??null,String(revision++),action,data])).rows[0].r);
 f.card=(await cc('create',{name:'Cartão avulsa fictícia',closing_day:10,due_day:17})).card_id;
 const buys=[];for(const amount of ['2000','3000'])buys.push(await cc('purchase',{amount_minor:amount,effective_on:'2020-01-02',description:'Compra avulsa legítima fictícia'}));
 const data=createData(f,{terms:{...createData(f).terms,payment:{medium:'card',account_id:null,card_id:f.card}},due:{mode:'confirmed',amount_minor:'5000'}});
 const made=await centralCreate(db,f,data),id=made.obligation_id;
 const adds=buys.map((b,i)=>({origin:{kind:'card_purchase',transaction_id:b.transaction_id},amount_minor:i===0?'2000':'3000',expected_origin_revision:'0',replaces_allocation_id:null}));
 const allocation=await centralCommand(db,f,'allocate',id,{allocations:adds,accept_excess:false,reason});const refunds=[];
 for(const [i,b]of buys.entries())for(const amount of split&&i===0?['750','1250']:[i===0?'2000':'3000'])refunds.push({purchase:b.transaction_id,...await cc('refund',{amount_minor:amount,effective_on:'2020-01-02',purchase_root_id:b.transaction_id,description:'Estorno real fictício'})});
 const v=await centralView(db,f,id),proofs=v.attendance.evidence.map(e=>({allocation_id:e.allocation_id,refund_transaction_ids:e.source.refunds.map(r=>r.id)})).reverse();
 const args={proofs,obligation_closed_confirmed:true,reason},p=await centralPrepare(db,f,'close_refund',id,args),uuid=randomUUID(),before=await financial(db,f);
 const closed=await centralExecute(db,f,'close_refund',id,args,p,uuid);assert.equal(await financial(db,f),before);
 return{f,id,cc,buys,refunds,allocation,args,p,uuid,closed,adds};
}
for(const split of [false,true])test(`Central LF02 exact sets: ${split?'multiple refunds per purchase':'two purchases'} close; partial/total release invalidates without losing history`,async()=>{
 const db=await connect();try{const s=await setup(db,split);let v=await centralView(db,s.f,s.id);assert.equal(v.attendance.state,'closed_by_refund');assert.equal(v.attendance.closure_valid,true);
  const history=await digest(db,s.f,['public.payable_refund_proofs']),money=await financial(db,s.f);
  await centralCommand(db,s.f,'release',s.id,{allocation_ids:[s.allocation.allocation_ids[0]],reason});
  v=await centralView(db,s.f,s.id);assert.equal(v.attendance.closure_valid,false);assert.equal(v.attendance.state,'needs_review');assert.ok(v.attendance.reasons.includes('CLOSURE_PROOF_INVALID'));
  const page=await tx(db,s.f.user,async()=>(await db.query("select public.get_personal_payables('\"2026-11-01\"','\"2026-11-30\"',null,20) r")).rows[0].r);assert.equal(page.items.find(i=>i.obligation.id===s.id).attendance.closure_valid,false);
  const r=s.refunds[0];await s.cc('correct',{transaction_id:r.transaction_id,reason:'Refund fictício corrigido',replacement:null});v=await centralView(db,s.f,s.id);assert.equal(v.attendance.closure_valid,false);
  await centralCommand(db,s.f,'release',s.id,{allocation_ids:[s.allocation.allocation_ids[1]],reason});v=await centralView(db,s.f,s.id);assert.equal(v.attendance.closure_valid,false);assert.equal(v.attendance.gross_effective_minor,'0');
  assert.equal(await digest(db,s.f,['public.payable_refund_proofs']),history);assert.equal((await db.query("select count(*)::int n from public.central_events where space_id=$1 and command='close_refund'",[s.f.space])).rows[0].n,1);
  assert.deepEqual(await centralExecute(db,s.f,'close_refund',s.id,s.args,s.p,s.uuid),{...s.closed,replayed:true});assert.notEqual(await financial(db,s.f),money); // Only explicit S2 correction changed ledger.
 }finally{await db.end();}
});
test('Central LF02: new allocation IDs with equal cardinality never satisfy historical proof IDs',async()=>{
 const db=await connect();try{const s=await setup(db);await centralCommand(db,s.f,'release',s.id,{allocation_ids:s.allocation.allocation_ids,reason});
  const again=await centralCommand(db,s.f,'allocate',s.id,{allocations:s.adds,accept_excess:false,reason});assert.equal(again.allocation_ids.length,2);assert.ok(again.allocation_ids.every(id=>!s.allocation.allocation_ids.includes(id)));
  const v=await centralView(db,s.f,s.id);assert.equal(v.attendance.closure_valid,false);assert.equal(v.attendance.state,'needs_review');
 }finally{await db.end();}
});
test('Central origins: exact requested metadata, global occupation, isolation and no truncated success',async()=>{
 const db=await connect();try{const f=await fixture(db),other=await fixture(db),fact=await bank(db,f),o=await centralCreate(db,f);
  const line=(await db.query("select l.id from public.journal_lines l where l.space_id=$1 and l.entry_id=$2 and l.account_id=$3",[f.space,fact.entry_id,f.account])).rows[0].id;
  const metadata=()=>tx(db,f.user,async()=>(await db.query("select public.get_personal_central_origins('bank',$1) r",[json([line])])).rows[0].r);
  assert.equal((await metadata()).items[0].current_allocation_id,null);const a=await centralCommand(db,f,'allocate',o.obligation_id,{allocations:[addition(f,fact.entry_id)],accept_excess:false,reason});
  const m=await metadata();assert.equal(m.complete,true);assert.equal(m.items.length,1);assert.equal(m.items[0].source_kind,'payable');assert.equal(m.items[0].current_allocation_id,a.allocation_ids[0]);
  await assert.rejects(tx(db,other.user,()=>db.query("select public.get_personal_central_origins('bank',$1)",[json([line])])),{code:'22023',message:'CENTRAL_RESOURCE_NOT_AVAILABLE'});
  await assert.rejects(tx(db,f.user,()=>db.query("select public.get_personal_central_origins('bank',$1)",[json([line,randomUUID()])])),{code:'22023',message:'CENTRAL_RESOURCE_NOT_AVAILABLE'});
  await assert.rejects(tx(db,f.user,()=>db.query("select public.get_personal_central_origins('bank',$1)",[json(Array.from({length:31},randomUUID))])),{code:'22023',message:'CENTRAL_INVALID_INPUT'});
 }finally{await db.end();}
});
test('Central rebind: S1 correction invalidates E, explicit legitimate descendant replaces atomically without new money',async()=>{
 const db=await connect();try{const f=await fixture(db),made=await centralCreate(db,f),fact=await bank(db,f,'4000'),a=await centralCommand(db,f,'allocate',made.obligation_id,{allocations:[addition(f,fact.entry_id)],accept_excess:false,reason});
  const correction=await tx(db,f.user,async()=>(await db.query('select public.correct_personal_movement($1,$2,$3,$4) r',[randomUUID(),fact.entry_id,'Correção fictícia real',{version:1,kind:'expense',account_id:f.account,destination_account_id:null,amount_minor:'3000',effective_on:'2020-01-02',description:'Substituto legítimo',category_id:null}])).rows[0].r);
  const v=await centralView(db,f,made.obligation_id);assert.equal(v.attendance.gross_effective_minor,'0');assert.equal(v.attendance.needs_review,true);
  // The lineage includes the original too. UUID ordering is not ancestry;
  // select the explicit replacement returned by the real S1 receipt.
  const descendant=v.attendance.evidence[0].source.descendants.find(d=>d.entry_id===correction.replacement_entry_id);assert.ok(descendant);assert.equal(descendant.effective,true);assert.notEqual(descendant.entry_id,fact.entry_id);
  const money=await financial(db,f);await centralCommand(db,f,'rebind',made.obligation_id,{previous_allocation_id:a.allocation_ids[0],replacement:addition(f,descendant.entry_id,'3000','0',a.allocation_ids[0]),reason});
  const after=await centralView(db,f,made.obligation_id);assert.equal(after.attendance.gross_effective_minor,'3000');assert.equal(after.attendance.needs_review,false);assert.equal(after.attendance.evidence.length,1);assert.notEqual(after.attendance.evidence[0].allocation_id,a.allocation_ids[0]);assert.equal(await financial(db,f),money);
 }finally{await db.end();}
});
test('Central S3: only confirmed ledger fact is evidence; undo invalidates E without erasing allocation/history',async()=>{
 const db=await connect();try{const f=await fixture(db),made=await centralCreate(db,f),data={version:1,account_id:f.account,file_digest:'c'.repeat(64),source_digest:null,parser:'s3:1:csv',mapping:null,rows:[{ordinal:1,decision:'expense',date:'2020-01-02',amount_minor:'-4000',description:'Importada avulsa fictícia',external_id:null,entry_id:null,category_id:null,reason:null,distinct:false}]};
  const batch=await tx(db,f.user,async()=>{const snapshot=(await db.query('select public.preview_personal_import($1) r',[data])).rows[0].r;return(await db.query('select public.confirm_personal_import($1,$2) r',[randomUUID(),{...data,snapshot}])).rows[0].r;});
  await centralCommand(db,f,'allocate',made.obligation_id,{allocations:[addition(f,batch.rows[0].entry_id)],accept_excess:false,reason});assert.equal((await centralView(db,f,made.obligation_id)).attendance.gross_effective_minor,'4000');
  await tx(db,f.user,()=>db.query('select public.undo_personal_import($1,$2,$3,false)',[randomUUID(),batch.batch_id,'Desfazer importação fictícia']));
  const money=await financial(db,f),v=await centralView(db,f,made.obligation_id);assert.equal(v.attendance.gross_effective_minor,'0');assert.equal(v.attendance.needs_review,true);assert.equal(v.attendance.evidence.length,1);assert.equal(await financial(db,f),money);
 }finally{await db.end();}
});
