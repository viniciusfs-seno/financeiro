import assert from 'node:assert/strict';
import test from 'node:test';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx} from './helpers/recurrence.mjs';
import {centralCreate,centralCommand,centralView,createData,json} from './helpers/central.mjs';

function shift(day,days){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
async function state(db,f){
 const result=[];
 for(const table of ['public.journal_entries','public.journal_lines','public.payable_obligations','public.central_events','public.central_operation_receipts','private.central_operation_manifests']){
  result.push((await db.query(`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]') v from ${table} t where space_id=$1`,[f.space])).rows[0].v);
 }
 return result;
}

const cases=[['leap-eve','2024-02-28'],['leap-day','2024-02-29'],['historical-midnight','2026-11-11'],['year-end','2026-12-31']];
for(const [label,due]of cases)test(`Central cutoff: ${label}, explicit windows preserve a reopened obligation and reads never write`,async()=>{
 const db=await connect();try{
  const f=await fixture(db),made=await centralCreate(db,f,createData(f,{due_on:due})),id=made.obligation_id;
  await centralCommand(db,f,'due',id,{mode:'confirm',due_minor:'10000',reason:'Confirmação sintética'});
  await centralCommand(db,f,'waive',id,{supplier_confirmed:true,reason:'Dispensa sintética'});
  await centralCommand(db,f,'reopen',id,{due:{mode:'unknown',amount_minor:null},reason:'Reabertura sintética'});
  const page=(from,to)=>tx(db,f.user,async()=>(await db.query('select public.get_personal_payables($1,$2) r',[json(from),json(to)])).rows[0].r);
  const before=await state(db,f),end=shift(due,89);
  const inside=await page(due,end);
  assert.equal(inside.items.length,1);assert.equal(inside.items[0].obligation.id,id);
  assert.equal(inside.items[0].obligation.due_on,due);assert.equal(inside.items[0].obligation.due_minor,null);
  assert.equal(inside.items[0].attendance.state,'pending');assert.equal(inside.coverage.overdue_outside.exists,false);
  const outside=await page(shift(due,1),shift(end,1));
  assert.equal(outside.items.length,0);assert.equal(outside.coverage.overdue_outside.exists,true);
  const current=await tx(db,f.user,async()=>(await db.query('select public.get_personal_payables() r')).rows[0].r);
  assert.equal(current.range.from,current.context.financial_day);
  assert.equal(current.range.to,shift(current.context.financial_day,89));
  assert.equal(current.items.length,due>=current.range.from&&due<=current.range.to?1:0);
  assert.equal(current.coverage.overdue_outside.exists,due<current.range.from);
  const direct=await centralView(db,f,id);
  assert.equal(direct.obligation.due_on,due);assert.equal(direct.attendance.state,'pending');
  const repeated=await page(due,end);
  assert.equal(repeated.items.length,1);assert.equal(repeated.items[0].obligation.id,id);
  assert.equal(repeated.items[0].obligation.due_on,due);
  assert.deepEqual(await state(db,f),before);
  await centralCommand(db,f,'reschedule',id,{due_on:shift(due,1),reason:'Reagendamento sintético'});
  const rescheduled=await state(db,f),again=await page(due,end);
  assert.equal(again.items.length,1);assert.equal(again.items[0].obligation.due_on,shift(due,1));
  assert.equal(again.items[0].obligation.due_minor,null);assert.equal(again.items[0].attendance.state,'pending');
  assert.deepEqual(rescheduled.slice(0,2),before.slice(0,2));
  assert.deepEqual(await state(db,f),rescheduled);
 }finally{await db.end();}
});
