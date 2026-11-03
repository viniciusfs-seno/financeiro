import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,terms,command,bank,addition,allocateArgs,preview,invocation,auth} from './helpers/recurrence.mjs';
import {centralCreate,centralPrepare,centralInvocation,centralView} from './helpers/central.mjs';

test('Central two payables cannot split one canonical origin, including a stale waiting request',async()=>{
 const db=await connect(),a=await connect(),b=await connect();let pending;
 try{
  const f=await fixture(db),one=await centralCreate(db,f),two=await centralCreate(db,f),fact=await bank(db,f),data={allocations:[addition(f,fact.entry_id,'1000')],accept_excess:false,reason:'Mesma origem em dois compromissos'};
  const p1=await centralPrepare(db,f,'allocate',one.obligation_id,data),p2=await centralPrepare(db,f,'allocate',two.obligation_id,data);
  for(const c of [a,b]){await c.query('begin');await c.query("set local statement_timeout='8s'");await auth(c,f.user);}
  await a.query(centralInvocation('allocate',one.obligation_id,data,p1));const pid=(await b.query('select pg_backend_pid() pid')).rows[0].pid;
  pending=b.query(centralInvocation('allocate',two.obligation_id,data,p2)).then(value=>({value}),error=>({error}));
  let waited=false;const deadline=performance.now()+4000;while(performance.now()<deadline){if((await db.query('select wait_event_type from pg_stat_activity where pid=$1',[pid])).rows[0]?.wait_event_type==='Lock'){waited=true;break;}await pause(20);}assert.equal(waited,true);
  await a.query('commit');const result=await pending;assert.equal(result.error?.code,'55000');assert.equal(result.error?.message,'CENTRAL_REVIEW_CONFLICT');await b.query('rollback');
  assert.equal((await centralView(db,f,one.obligation_id)).attendance.gross_effective_minor,'1000');assert.equal((await centralView(db,f,two.obligation_id)).attendance.gross_effective_minor,'0');
  assert.equal((await db.query('select count(*)::int n from private.central_origin_claims where space_id=$1',[f.space])).rows[0].n,1);
  assert.equal((await db.query('select count(*)::int n from public.payable_allocations where space_id=$1',[f.space])).rows[0].n,1);
 }finally{await a.query('rollback');if(pending)await pending;await b.query('rollback');await a.end();await b.end();await db.end();}
});

test('Central reminder respects M1 paused free slots; protected active obligations remain eligible and explicit resume restores alerts',async()=>{
 const db=await connect();try{
  const f=await fixture(db),ctx=await tx(db,f.user,async()=>(await db.query('select public.get_personal_central_context() r')).rows[0].r),day=ctx.context.financial_day;
  async function series(){const r=await command(db,f,'C01',{p_terms:terms(f),p_schedule:{frequency:'weekly',anchor_on:day,starts_on:day,ends_before:null}});return{series_id:r.changes.series_id,segment_id:r.result.segment_id,ordinal:'0'};}
  const free=await series(),protectedKey=await series();
  await command(db,f,'C06',{p_key:protectedKey,p_mode:'confirm',p_due_minor:'10000',p_reason:'Devido protegido explícito'});
  const lifecycle=(key,action)=>command(db,f,'C04',{p_series_id:key.series_id,p_segment_id:key.segment_id,p_action:action,p_from_ordinal:'0',p_until_ordinal:'1',p_reason:'Pausa ou retomada explícita'});
  await lifecycle(free,'pause');await lifecycle(protectedKey,'pause');
  const read=key=>tx(db,f.user,async()=>(await db.query('select public.get_personal_central_reminder($1) r',[{kind:'recurrence',key}])).rows[0].r);
  const paused=await read(free);assert.equal(paused.source.material.intent,'paused');assert.equal(paused.evaluation.visible,false,'Paused free slots must not generate a collection reminder');assert.equal(paused.evaluation.reason,null);
  const protectedView=await read(protectedKey);assert.equal(protectedView.source.material.intent,'active');assert.equal(protectedView.evaluation.visible,true);
  await lifecycle(free,'resume');assert.equal((await read(free)).evaluation.visible,true);
 }finally{await db.end();}
});

test('Central failed COMMIT after claiming an origin releases all effects and lets the waiting M1 command acquire it',async()=>{
 const db=await connect(),a=await connect(),b=await connect();let pending;
 try{
  const f=await fixture(db),made=await centralCreate(db,f),s=await command(db,f,'C01',{p_terms:terms(f),p_schedule:{frequency:'monthly',anchor_on:'2030-01-31',starts_on:'2030-02-10',ends_before:null}}),key={series_id:s.changes.series_id,segment_id:s.result.segment_id,ordinal:'0'},fact=await bank(db,f);
  const data={allocations:[addition(f,fact.entry_id)],accept_excess:false,reason:'Reserva que será revertida integralmente'},cp=await centralPrepare(db,f,'allocate',made.obligation_id,data),args=allocateArgs(key,data.allocations),mp=await preview(db,f,'C10',args,key),request=randomUUID();
  for(const c of [a,b]){await c.query('begin');await c.query("set local statement_timeout='8s'");await auth(c,f.user);}
  await a.query(centralInvocation('allocate',made.obligation_id,data,cp,request));
  const pid=(await b.query('select pg_backend_pid() pid')).rows[0].pid;
  pending=b.query(invocation('C10',args,mp)).then(v=>({value:v.rows[0].r}),error=>({error}));
  let waited=false;const deadline=performance.now()+4000;while(performance.now()<deadline){if((await db.query('select wait_event_type from pg_stat_activity where pid=$1',[pid])).rows[0]?.wait_event_type==='Lock'){waited=true;break;}await pause(20);}assert.equal(waited,true);
  await a.query('reset role');await a.query('update private.central_operation_manifests set plan=plan-0 where space_id=$1 and request_id=$2',[f.space,request]);
  await assert.rejects(a.query('commit'),{code:'23514',message:'CENTRAL_COMMIT_INCOMPLETE'});await a.query('rollback');
  const done=await pending;if(done.error)throw done.error;await b.query('commit');
  const claim=(await db.query('select source_kind,allocation_id from private.central_origin_claims where space_id=$1',[f.space])).rows;assert.deepEqual(claim,[{source_kind:'recurrence',allocation_id:done.value.changes.allocation_ids[0]}]);
  assert.equal((await centralView(db,f,made.obligation_id)).attendance.gross_effective_minor,'0');
  for(const table of ['public.payable_allocations','public.payable_allocation_releases'])assert.equal((await db.query(`select count(*)::int n from ${table} where space_id=$1`,[f.space])).rows[0].n,0);
  for(const table of ['public.central_events','public.central_operation_receipts','private.central_operation_manifests'])assert.equal((await db.query(`select count(*)::int n from ${table} where space_id=$1 and ${table.endsWith('central_events')?'operation_id':'request_id'}=$2`,[f.space,request])).rows[0].n,0);
 }finally{await a.query('rollback');if(pending)await pending;await b.query('rollback');await a.end();await b.end();await db.end();}
});
