import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,command,terms} from './helpers/recurrence.mjs';
import {planningPolicy,planningProjection,goalBody,planningCommand} from './helpers/planning.mjs';

test('M3 bounded scale: 1/100/500 real series, 90 days and 12 months with explicit cost refusal',async()=>{
 const db=await connect();try{const f=await fixture(db);await planningPolicy(db,f,{margin_minor:'0'});
  const day=await tx(db,f.user,async()=>(await db.query("select public.get_personal_planning_context()->'context'->>'financial_day' d")).rows[0].d);
  const measurement=[];
  for(let i=1;i<=500;i++){
   await command(db,f,'C01',{p_terms:terms(f),p_schedule:{frequency:'monthly',anchor_on:day,starts_on:day,ends_before:null}});
   if([1,100,500].includes(i)){
    let at=performance.now();const p=await planningProjection(db,f);measurement.push({series:i,horizon:'90d',ms:Math.round(performance.now()-at),flows:p.flows.length,complete:p.conservative.complete});assert.equal(p.conservative.complete,true);assert(p.flows.length>=i);
    const horizon=(await db.query("select ($1::date+interval '12 months')::date::text d",[day])).rows[0].d;
    at=performance.now();if(i<500){const year=await planningProjection(db,f,{horizon_on:horizon});assert.equal(year.conservative.complete,true);measurement.push({series:i,horizon:'12m',ms:Math.round(performance.now()-at),flows:year.flows.length});}
    else{await assert.rejects(planningProjection(db,f,{horizon_on:horizon}),{code:'54000'});measurement.push({series:i,horizon:'12m',explicit_cost_refusal:'54000',ms:Math.round(performance.now()-at)});}
   }
  }
  // A separate space is not enumerated by this user's projection.
  const other=await fixture(db);await planningPolicy(db,other,{margin_minor:'0'});const isolated=await planningProjection(db,other);assert.equal(isolated.flows.length,0);
  const at=performance.now();await planningCommand(db,other,'save_goal','goal',goalBody());measurement.push({operation:'goal COMMIT',ms:Math.round(performance.now()-at)});
  const plan=(await db.query('explain (analyze,buffers,format json) select id from public.planning_resources where space_id=$1 and kind=$2 order by id limit 20',[other.space,'goal'])).rows[0]['QUERY PLAN'][0];
  console.log('M3 bounded synthetic measurements:',JSON.stringify({measurement,access:{node:plan.Plan['Node Type'],shared_hits:plan.Plan['Shared Hit Blocks'],execution_ms:plan['Execution Time']}}));
 }finally{await db.end();}
});
