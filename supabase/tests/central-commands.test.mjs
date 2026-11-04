import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,bank,addition,create,command,allocateArgs} from './helpers/recurrence.mjs';
import {centralCreate,centralView,centralCommand,centralPrepare,centralExecute,centralInvocation,createData} from './helpers/central.mjs';
const reason='Decisão explícita fictícia';
test('Central real commands: independent identity, exact V/D/E, partial/rebate/release/waive/reopen/cancel/restore and history',async()=>{
 const db=await connect();try{const f=await fixture(db),receipt=await centralCreate(db,f),id=receipt.obligation_id;
  assert.ok(id);assert.equal((await db.query('select count(*)::int n from public.recurrence_series where space_id=$1',[f.space])).rows[0].n,0);
  let view=await centralView(db,f,id);assert.equal(view.obligation.due_minor,null);assert.equal(view.attendance.estimated_remaining_minor,'10000');
  await centralCommand(db,f,'due',id,{mode:'confirm',due_minor:'10000',reason});
  const fact=await bank(db,f,'4000'),before=(await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n;
  const allocation=await centralCommand(db,f,'allocate',id,{allocations:[addition(f,fact.entry_id)],accept_excess:false,reason});
  view=await centralView(db,f,id);assert.equal(view.attendance.state,'partial');assert.equal(view.attendance.confirmed_remaining_minor,'6000');
  await centralCommand(db,f,'rebate',id,{due_minor:'4000',supplier_confirmed:true,reason});assert.equal((await centralView(db,f,id)).attendance.state,'attended');
  await assert.rejects(centralCommand(db,f,'cancel',id,{reason}),e=>e.code==='55000'&&e.message==='CENTRAL_E0_REQUIRED');
  await centralCommand(db,f,'release',id,{allocation_ids:allocation.allocation_ids,reason});
  await centralCommand(db,f,'waive',id,{supplier_confirmed:true,reason});assert.equal((await centralView(db,f,id)).attendance.state,'waived');
  await centralCommand(db,f,'reopen',id,{due:{mode:'unknown',amount_minor:null},reason});assert.equal((await centralView(db,f,id)).obligation.due_minor,null);
  await centralCommand(db,f,'reschedule',id,{due_on:'2026-11-12',reason});
  await centralCommand(db,f,'revise',id,{terms:{...createData(f).terms,name:'Nome revisado fictício'},reason});
  await centralCommand(db,f,'cancel',id,{reason});await centralCommand(db,f,'restore',id,{due:{mode:'confirmed',amount_minor:'5000'},reason});
  view=await centralView(db,f,id);assert.equal(view.obligation.due_minor,'5000');assert.equal(view.obligation.due_on,'2026-11-12');assert.equal(view.obligation.intent,'active');
  assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,before);
  assert.equal((await db.query('select count(*)::int n from public.payable_allocations where space_id=$1',[f.space])).rows[0].n,1);
 }finally{await db.end();}
});
test('Central replay: same receipt after later mutations, divergent payload conflict, stale preview no extra effects',async()=>{
 const db=await connect();try{const f=await fixture(db),data=createData(f),prepared=await centralPrepare(db,f,'create',null,data),request=randomUUID();
  const first=await centralExecute(db,f,'create',null,data,prepared,request);await centralCommand(db,f,'cancel',first.obligation_id,{reason});
  const replay=await centralExecute(db,f,'create',null,data,prepared,request);assert.deepEqual(replay,{...first,replayed:true});
  const other=createData(f,{reason:'Outra intenção fictícia'}),next=await centralPrepare(db,f,'create',null,other);
  await assert.rejects(centralExecute(db,f,'create',null,other,next,request),e=>e.code==='23505'&&e.message==='CENTRAL_IDEMPOTENCY_CONFLICT');
  const stale=await centralPrepare(db,f,'create',null,data);await centralCreate(db,f);
  await assert.rejects(centralExecute(db,f,'create',null,data,stale),e=>e.code==='55000'&&e.message==='CENTRAL_REVIEW_CONFLICT');
  assert.equal((await db.query('select count(*)::int n from public.payable_obligations where space_id=$1',[f.space])).rows[0].n,2);
 }finally{await db.end();}
});
test('Central/M1 exclusivity: both directions, explicit release and no synthetic recurrence for payable',async()=>{
 const db=await connect();try{const f=await fixture(db),payable=await centralCreate(db,f),series=await create(db,f),segment=(await db.query('select id from public.recurrence_segments where space_id=$1 and series_id=$2',[f.space,series.changes.series_id])).rows[0].id;
  const key={series_id:series.changes.series_id,segment_id:segment,ordinal:'0'},fact=await bank(db,f),data={allocations:[addition(f,fact.entry_id)],accept_excess:false,reason};
  const allocated=await centralCommand(db,f,'allocate',payable.obligation_id,data);
  await assert.rejects(command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)])),e=>e.code==='55000'&&e.message==='S4_ORIGIN_OCCUPIED');
  await centralCommand(db,f,'release',payable.obligation_id,{allocation_ids:allocated.allocation_ids,reason});
  const recurring=await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)]));
  await assert.rejects(centralCommand(db,f,'allocate',payable.obligation_id,{...data,allocations:[addition(f,fact.entry_id,'4000','1')]}),e=>e.code==='55000'&&e.message==='CENTRAL_ORIGIN_OCCUPIED');
  assert.equal(recurring.changes.allocation_ids.length,1);assert.equal((await db.query('select count(*)::int n from private.central_origin_claims where space_id=$1',[f.space])).rows[0].n,1);
 }finally{await db.end();}
});
test('Central COMMIT: incomplete manifest rolls back all effects, events, receipts, claims and revision',async()=>{
 const db=await connect();try{const f=await fixture(db),data=createData(f),p=await centralPrepare(db,f,'create',null,data),request=randomUUID();
  await assert.rejects(tx(db,f.user,async()=>{await db.query(centralInvocation('create',null,data,p,request));await db.query('reset role');await db.query("update private.central_operation_manifests set plan=plan-0 where space_id=$1 and request_id=$2",[f.space,request]);}),e=>e.code==='23514'&&e.message==='CENTRAL_COMMIT_INCOMPLETE');
  for(const table of ['payable_obligations','central_events','central_operation_receipts','central_space_heads'])assert.equal((await db.query(`select count(*)::int n from public.${table} where space_id=$1`,[f.space])).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from private.central_operation_manifests where space_id=$1',[f.space])).rows[0].n,0);
  const fixed=await centralExecute(db,f,'create',null,data,p,request);assert.equal(fixed.entity_revision,'1');
 }finally{await db.end();}
});
test('Central original JSON types and dates: numbers, extra keys, zero D and impossible dates refused before writes',async()=>{
 const db=await connect();try{const f=await fixture(db);
  for(const data of [createData(f,{due_on:'2026-02-30'}),createData(f,{extra:true}),createData(f,{due:{mode:'confirmed',amount_minor:'0'}}),createData(f,{due:{mode:'confirmed',amount_minor:100}})]){
   await assert.rejects(centralPrepare(db,f,'create',null,data),e=>e.code==='22023');
  }
  const zero=await centralCreate(db,f,createData(f,{terms:{...createData(f).terms,forecast:{mode:'fixed',amount_minor:'0'}}}));
  assert.equal((await centralView(db,f,zero.obligation_id)).attendance.estimated_remaining_minor,'0');
 }finally{await db.end();}
});
test('Central A/B/anonymous: owner isolation, no private EXECUTE and no direct client DML',async()=>{
 const db=await connect();try{const a=await fixture(db),b=await fixture(db),created=await centralCreate(db,a);
  await assert.rejects(centralView(db,b,created.obligation_id),e=>e.code==='22023');
  const rows=await tx(db,b.user,async()=>(await db.query('select id from public.payable_obligations')).rows);assert.equal(rows.length,0);
  await assert.rejects(tx(db,a.user,async()=>db.query('delete from public.payable_obligations where id=$1',[created.obligation_id])),e=>e.code==='42501');
  await assert.rejects(tx(db,a.user,async()=>db.query("select private.central_arguments('cancel','null','{}')")),e=>e.code==='42501');
  await db.query('begin');await db.query('set local role anon');await assert.rejects(db.query('select public.get_personal_central_context()'),e=>e.code==='42501');await db.query('rollback');
  assert.ok((await centralView(db,a,created.obligation_id)).obligation.id);
 }finally{await db.end();}
});
