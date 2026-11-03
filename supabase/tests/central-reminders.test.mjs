import assert from 'node:assert/strict';
import test from 'node:test';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx} from './helpers/recurrence.mjs';
import {centralCreate,centralView,centralCommand,centralPrepare,centralExecute,createData,json} from './helpers/central.mjs';
const reason='Preferência explícita fictícia';
function offset(day,n){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
const read=async(db,f,target)=>tx(db,f.user,async()=>(await db.query('select public.get_personal_central_reminder($1) r',[target])).rows[0].r);
test('Central reminders persist seen/snooze, exclude name-only changes, invalidate material changes and respect silence',async()=>{
 const db=await connect();try{const f=await fixture(db),ctx=await tx(db,f.user,async()=>(await db.query('select public.get_personal_central_context() r')).rows[0].r),day=ctx.context.financial_day;
  const base=createData(f,{due_on:offset(day,2)}),created=await centralCreate(db,f,base),id=created.obligation_id,target={kind:'payable',id};
  let view=await read(db,f,target);assert.equal(view.preference.lead_days,3);assert.equal(view.evaluation.visible,true);assert.equal(view.decision,null);
  const before=(await db.query('select count(*)::int n from public.central_events where space_id=$1',[f.space])).rows[0].n;await read(db,f,target);
  assert.equal((await db.query('select count(*)::int n from public.central_events where space_id=$1',[f.space])).rows[0].n,before);
  await centralCommand(db,f,'reminder',null,{target,situation_token:view.source.situation_token,action:'seen',until:null,reason});
  assert.equal((await read(db,f,target)).evaluation.visible,false);
  await centralCommand(db,f,'revise',id,{terms:{...base.terms,name:'Somente descrição nova'},reason});assert.equal((await read(db,f,target)).evaluation.visible,false);
  await centralCommand(db,f,'reschedule',id,{due_on:offset(day,1),reason});view=await read(db,f,target);assert.equal(view.evaluation.visible,true);assert.equal(view.evaluation.stale_decision,true);
  await centralCommand(db,f,'reminder',null,{target,situation_token:view.source.situation_token,action:'snooze',until:offset(day,2),reason});view=await read(db,f,target);assert.equal(view.evaluation.snoozed,true);assert.equal(view.evaluation.visible,false);
  await centralCommand(db,f,'due',id,{mode:'confirm',due_minor:'5000',reason});view=await read(db,f,target);assert.equal(view.evaluation.visible,true);assert.equal(view.evaluation.snoozed,false);
  await centralCommand(db,f,'preferences',null,{source_kind:'payable',enabled:false,lead_days:'3',overdue:true,reason});assert.equal((await read(db,f,target)).evaluation.visible,false);
  assert.equal((await centralView(db,f,id)).obligation.due_minor,'5000');
  assert.equal((await db.query('select count(*)::int n from public.central_reminder_states where space_id=$1',[f.space])).rows[0].n,1);
 }finally{await db.end();}
});
test('Central reminders: original receipt replays after situation changes; stale seen confirmation cannot acknowledge new state',async()=>{
 const db=await connect();try{const f=await fixture(db),created=await centralCreate(db,f),target={kind:'payable',id:created.obligation_id},view=await read(db,f,target);
  const data={target,situation_token:view.source.situation_token,action:'seen',until:null,reason},p=await centralPrepare(db,f,'reminder',null,data);
  await centralCommand(db,f,'reschedule',created.obligation_id,{due_on:'2027-01-01',reason});
  await assert.rejects(centralExecute(db,f,'reminder',null,data,p),e=>e.code==='55000'&&e.message==='CENTRAL_REVIEW_CONFLICT');
  assert.equal((await db.query('select count(*)::int n from public.central_reminder_states where space_id=$1',[f.space])).rows[0].n,0);
  const current=await read(db,f,target),request='12345678-0000-4000-8000-000000000001',fresh={...data,situation_token:current.source.situation_token},prepared=await centralPrepare(db,f,'reminder',null,fresh);
  const receipt=await centralExecute(db,f,'reminder',null,fresh,prepared,request);await centralCommand(db,f,'cancel',created.obligation_id,{reason});
  assert.deepEqual(await centralExecute(db,f,'reminder',null,fresh,prepared,request),{...receipt,replayed:true});
 }finally{await db.end();}
});
test('Central paginated read: inclusive dates, no synthetic cash total, stable IDs, fresh financial fingerprint and history',async()=>{
 const db=await connect();try{const f=await fixture(db);await centralCreate(db,f);const other=await centralCreate(db,f,createData(f,{terms:{...createData(f).terms,name:'Outra avulsa'}}));
  const query=cursor=>tx(db,f.user,async()=>(await db.query('select public.get_personal_payables($1,$2,$3,1) r',[json('2026-11-10'),json('2026-11-10'),cursor])).rows[0].r);
  const first=await query(null);assert.equal(first.items.length,1);assert.equal(first.coverage.page.has_more,true);assert.equal(first.range.end_inclusive,true);assert.equal('total_minor' in first,false);
  const next=await query(first.next_cursor);assert.equal(next.items.length,1);assert.notEqual(next.items[0].obligation.id,first.items[0].obligation.id);assert.equal(next.next_cursor,null);
  await centralCommand(db,f,'revise',other.obligation_id,{terms:{...createData(f).terms,name:'Revisada'},reason});
  await assert.rejects(query(first.next_cursor),e=>e.code==='55000'&&e.message==='CENTRAL_CURSOR_CONFLICT');
  const history=await tx(db,f.user,async()=>(await db.query('select public.get_personal_central_history($1,null,1) r',[json(other.obligation_id)])).rows[0].r);assert.equal(history.items[0].command,'revise');assert.ok(history.next_cursor);
  const older=await tx(db,f.user,async()=>(await db.query('select public.get_personal_central_history($1,$2,1) r',[json(other.obligation_id),history.next_cursor])).rows[0].r);assert.equal(older.items[0].command,'create');
 }finally{await db.end();}
});
