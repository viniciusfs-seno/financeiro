import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx} from './helpers/recurrence.mjs';
import {centralCreate,centralPrepare,centralExecute,createData,json} from './helpers/central.mjs';
// Scale is independent of a day rollover; previews still use the real DB clock.
const scaleTimezone=utcHour=>utcHour>=6&&utcHour<18?'UTC':'Etc/GMT+12';
test('Central scale fixture stays six hours away from midnight for every UTC hour',()=>{
 for(let hour=0;hour<24;hour++){
  const zone=scaleTimezone(hour),localHour=(hour+(zone==='UTC'?0:12))%24;
  assert(localHour>=6&&localHour<18);
 }
 assert.equal(scaleTimezone(23),scaleTimezone(0));
});

test('Central scale setup does not bypass a stale financial-day confirmation',async()=>{
 const db=await connect();try{const f=await fixture(db),data=createData(f),prepared=await centralPrepare(db,f,'create',null,data);
  const stale={...prepared,review:{...prepared.review,context:{...prepared.review.context}}};stale.review.context.financial_day=(await db.query("select ($1::date-1)::text d",[prepared.review.context.financial_day])).rows[0].d;
  await assert.rejects(centralExecute(db,f,'create',null,data,stale),{code:'55000',message:'CENTRAL_REVIEW_CONFLICT'});
  assert.equal((await db.query('select count(*) from public.payable_obligations where space_id=$1',[f.space])).rows[0].count,'0');
  await centralCreate(db,f,data);assert.equal((await db.query('select count(*) from public.payable_obligations where space_id=$1',[f.space])).rows[0].count,'1');
 }finally{await db.end();}
});

test('Central bounded completeness: real commands 1/100/500, exact long pagination and explicit refusal at501',async()=>{
 const db=await connect();try{const hour=(await db.query("select extract(hour from clock_timestamp() at time zone 'UTC')::integer h")).rows[0].h;
  const f=await fixture(db,null,scaleTimezone(hour));let count=0;
  const query=(cursor=null)=>tx(db,f.user,async()=>(await db.query('select public.get_personal_payables($1,$2,$3,100) r',[json('2026-11-10'),json('2026-11-10'),cursor])).rows[0].r);
  for(const n of [1,100,500]){const start=performance.now();while(count<n){count++;await centralCreate(db,f,createData(f,{terms:{...createData(f).terms,name:'Avulsa fictícia '+count}}));}const created=performance.now()-start,readStart=performance.now(),first=await query();assert.equal(first.items.length,Math.min(n,100));assert.equal(first.coverage.interval_evaluation,'complete');assert.equal(first.coverage.page.has_more,n>100);console.log(JSON.stringify({scenario:'central_small_scale',obligations:n,setup_ms:Math.round(created),first_page_ms:Math.round(performance.now()-readStart)}));}
  let p=await query(),ids=p.items.map(i=>i.obligation.id),pages=1;while(p.next_cursor){p=await query(p.next_cursor);ids.push(...p.items.map(i=>i.obligation.id));pages++;}assert.equal(pages,5);assert.equal(ids.length,500);assert.equal(new Set(ids).size,500);
  await centralCreate(db,f,createData(f));await assert.rejects(query(),{code:'54000',message:'CENTRAL_COVERAGE_LIMIT'});
 }finally{await db.end();}
});
