import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,auth} from './helpers/recurrence.mjs';
import {goalBody,planningCommand,planningPolicy,planningProjection,planningPrepare,planningExecute,planningInvocation} from './helpers/planning.mjs';

async function populated(db,count){
 const f=await fixture(db);await tx(db,f.user,()=>db.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Cobertura sintética de limite',null)",[randomUUID(),f.account]));await planningPolicy(db,f,{margin_minor:'0'});
 let first;for(let start=1;start<count;start+=99){const changes=Array.from({length:Math.min(99,count-start)},(_,i)=>({id:randomUUID(),kind:'goal',body:goalBody({name:'Meta sintética de capacidade '+(start+i),paused:start+i>2})}));first??=changes[0].id;
  // Privileged local fixture only, built through exact manifests/events/receipts,
  // real deferred guards and COMMIT. No public fixture API or disabled triggers.
  await db.query('begin');try{await db.query("set local statement_timeout='8s'");await db.query("select set_config('request.jwt.claim.sub',$1,true)",[f.user]);await db.query("select pg_advisory_xact_lock(hashtextextended('financeiro:m3:space:'||$1,0))",[f.space]);
   await db.query("select private.m3_build($1,$2,'save_goal',$3,$4,$5,$6,private.m3_fingerprint($1))",[f.space,randomUUID(),changes[0].id,{fixture:true},JSON.stringify(changes),'Fixture privilegiada de orçamento de recursos']);await db.query('commit');
  }catch(e){await db.query('rollback');throw e;}
 }
 return{...f,first};
}
test('M3 resource ceiling rejects the crossing command and preserves read/edit/replay at exactly 1000',async()=>{
 const db=await connect(),other=await connect(),observer=await connect();let pending;try{const f=await populated(db,999);
  const p=await planningPrepare(db,f,'save_goal','goal',goalBody({paused:true})),q=await planningPrepare(db,f,'save_goal','goal',goalBody({name:'Concorrente no último lugar',paused:true})),request=randomUUID();
  await db.query('begin');await auth(db,f.user);const last=(await db.query(planningInvocation(p,request))).rows[0].r;
  await other.query('begin');await auth(other,f.user);await other.query("set local statement_timeout='8s'");pending=other.query(planningInvocation(q)).then(()=>null,e=>e);
  let blocked=false;for(let i=0;i<100;i++){if((await observer.query('select cardinality(pg_blocking_pids($1))>0 blocked',[other.processID])).rows[0].blocked){blocked=true;break;}await new Promise(resolve=>setTimeout(resolve,10));}assert.equal(blocked,true);
  await db.query('commit');assert.equal((await pending).code,'55000');await other.query('rollback');let error;
  try{await planningCommand(db,f,'save_goal','goal',goalBody());}catch(e){error=e;}
  if(!error){const count=(await db.query('select count(*) from public.planning_resources where space_id=$1',[f.space])).rows[0].count;let readCode;try{await planningProjection(db,f);}catch(e){readCode=e.code;}assert.fail(`Crossing command committed ${count} resources; subsequent projection refused ${readCode}`);}
  assert.equal(error.code,'54000');assert.equal((await planningProjection(db,f)).conservative.complete,true);
  await planningCommand(db,f,'save_goal','goal',goalBody({name:'Revisão ainda permitida no teto',paused:true}),f.first);assert.equal((await planningProjection(db,f)).conservative.complete,true);
  assert.deepEqual(await planningExecute(db,f,p,request),{...last,replayed:true});
  assert.equal((await db.query('select count(*) from public.planning_resources where space_id=$1',[f.space])).rows[0].count,'1000');
 }finally{await db.query('rollback');await other.query('rollback');await pending;await db.end();await other.end();await observer.end();}
});
test('M3 atomic distribution refuses a batch that would cross remaining resource capacity',async()=>{
 const db=await connect();try{const f=await populated(db,999);await assert.rejects(tx(db,f.user,async()=>{
  const context=(await db.query('select public.get_personal_planning_context() r')).rows[0].r,suggestion=(await db.query('select public.suggest_personal_goal_distribution() r')).rows[0].r;assert.equal(suggestion.allocations.filter(a=>BigInt(a.amount_minor)>0n).length,2);
  await db.query('select public.preview_personal_goal_distribution($1,$2,$3,$4)',[JSON.stringify(f.account),suggestion,{space_revision:context.space_revision},JSON.stringify('Lote além da capacidade disponível')]);
 }),{code:'54000'});
  assert.equal((await db.query('select count(*) from public.planning_resources where space_id=$1',[f.space])).rows[0].count,'999');
  const state=async()=>(await db.query(`select jsonb_build_object('resources',(select count(*) from public.planning_resources where space_id=$1),'events',(select count(*) from public.planning_events where space_id=$1),'receipts',(select count(*) from public.planning_receipts where space_id=$1),'manifests',(select count(*) from private.planning_manifests where space_id=$1),'revision',(select revision::text from public.planning_heads where space_id=$1)) s`,[f.space])).rows[0].s,before=await state();
  const changes=[0,1].map(()=>({id:randomUUID(),kind:'goal',body:goalBody({paused:true})}));await db.query('begin');try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[f.user]);await db.query("select pg_advisory_xact_lock(hashtextextended('financeiro:m3:space:'||$1,0))",[f.space]);
   await assert.rejects(db.query("select private.m3_build($1,$2,'save_goal',$3,$4,$5,$6,private.m3_fingerprint($1))",[f.space,randomUUID(),changes[0].id,{fixture:true},JSON.stringify(changes),'Prova privilegiada do trigger após uma linha válida']),{code:'54000',message:'M3_RESOURCE_CAPACITY_EXCEEDED'});
  }finally{await db.query('rollback');}assert.deepEqual(await state(),before,'A row inserted before the capacity refusal, its event, head and manifest must all roll back');
 }finally{await db.end();}
});
