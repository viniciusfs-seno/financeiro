import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,bank,auth,command,terms,addition,allocateArgs} from './helpers/recurrence.mjs';
import {centralCreate,centralCommand,createData} from './helpers/central.mjs';
import {goalBody,planningCommand,planningPolicy,planningProjection,planningPrepare,planningInvocation} from './helpers/planning.mjs';
async function ready(db){const f=await fixture(db);await tx(db,f.user,()=>db.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Receita sintética',null)",[randomUUID(),f.account]));await planningPolicy(db,f,{margin_minor:'0'});return f;}
const detail=(db,f,id)=>tx(db,f.user,async()=>(await db.query('select public.get_personal_planning_resource($1) r',[JSON.stringify(id)])).rows[0].r);
test('M3 audit: selected-pool surplus does not reconcile an uncovered reserve in another source account',async()=>{
 const db=await connect();try{const f=await ready(db);const second=await tx(db,f.user,async()=>(await db.query("select public.create_personal_asset_account($1,'Outra conta sintética','100000','2020-01-01') r",[randomUUID()])).rows[0].r);
  await planningPolicy(db,f,{accounts:[f.account,second.account_id],margin_minor:'0'});const g=await planningCommand(db,f,'save_goal','goal',goalBody());await planningCommand(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'80000',coverage:[]});
  await bank(db,f,'50000');assert.equal((await detail(db,f,g.resource_id)).derived.needs_review,true);
  const p=await planningProjection(db,f);assert.equal(p.base_minor,'150000');assert.equal(p.conservative.minimum_minor,'70000');assert.equal(p.conservative.complete,false);assert.equal(p.conservative.budget_minor,null);assert(p.conservative.reasons.includes('RESERVE_COVERAGE_REQUIRES_REVIEW'));
  await assert.rejects(tx(db,f.user,()=>db.query('select public.suggest_personal_goal_distribution()')),{code:'55000'});
  await tx(db,f.user,()=>db.query("select public.post_personal_movement($1,'income',$2,null,'30000','2020-01-03','Cobertura real restabelecida',null)",[randomUUID(),f.account]));
  const restored=await planningProjection(db,f);assert.equal(restored.conservative.complete,true);assert.equal(restored.conservative.budget_minor,'100000');
 }finally{await db.end();}
});
for(const winner of [0,1])test(`M3 audit: project ${winner+1} wins a real cost lock; stale loser and refreshed duplicate both leave one assignment`,async()=>{
 const a=await connect(),b=await connect(),observer=await connect();let pending;
 try{const f=await ready(a),day=(await planningProjection(a,f)).base_on,projects=[];for(let i=0;i<2;i++)projects.push(await planningCommand(a,f,'save_project','project',{name:'Projeto concorrente '+i,starts_on:day,ends_on:day,budget_minor:'100000',active:false}));const expense=await bank(a,f),origin={kind:'bank',entry_id:expense.entry_id};
  const body=i=>({project_id:projects[i].resource_id,origin,active:true}),p=await planningPrepare(a,f,'assign_cost','cost',body(winner)),q=await planningPrepare(a,f,'assign_cost','cost',body(1-winner));
  await a.query('begin');await auth(a,f.user);await a.query(planningInvocation(p));await b.query('begin');await auth(b,f.user);await b.query("set local statement_timeout='8s'");pending=b.query(planningInvocation(q)).then(()=>null,e=>e);
  let blocked=false;for(let i=0;i<100;i++){if((await observer.query('select cardinality(pg_blocking_pids($1))>0 blocked',[b.processID])).rows[0].blocked){blocked=true;break;}await new Promise(resolve=>setTimeout(resolve,10));}assert.equal(blocked,true);await a.query('commit');assert.equal((await pending).code,'55000');await b.query('rollback');
  await assert.rejects(planningCommand(b,f,'assign_cost','cost',body(1-winner)),{code:'23505'});assert.equal((await observer.query("select count(*) from public.planning_resources where space_id=$1 and kind='cost'",[f.space])).rows[0].count,'1');assert.equal((await detail(observer,f,projects[1-winner].resource_id)).derived.net_cost_minor,'0');
 }finally{await a.query('rollback');await b.query('rollback');await pending;await a.end();await b.end();await observer.end();}
});
test('M3 audit: released project cost cannot silently keep a realized item covered',async()=>{
 const db=await connect();try{const f=await ready(db),day=(await planningProjection(db,f)).base_on;
  const project=await planningCommand(db,f,'save_project','project',{name:'Projeto sintético',starts_on:day,ends_on:day,budget_minor:'100000',active:true});
  const expense=await bank(db,f,'10000'),origin={kind:'bank',entry_id:expense.entry_id};const cost=await planningCommand(db,f,'assign_cost','cost',{project_id:project.resource_id,origin,active:true});
  await planningCommand(db,f,'save_item','item',{name:'Item realizado',total_minor:'10000',entry_minor:'0',entry_on:day,due_dates:[day],active:true,project_id:project.resource_id,real_origin:origin,target:null,medium:'bank',card_id:null});
  assert.equal((await detail(db,f,project.resource_id)).derived.needs_review,false);
  await planningCommand(db,f,'release_cost','cost',{...cost.body,active:false},cost.resource_id);
  const d=await detail(db,f,project.resource_id);assert.equal(d.derived.needs_review,true);assert.equal(d.derived.known_funding_gap_minor,null);
  const p=await planningProjection(db,f);assert.equal(p.conservative.complete,false);assert(p.conservative.reasons.includes('REALIZATION_REQUIRES_REVIEW'));
  await planningCommand(db,f,'assign_cost','cost',{project_id:project.resource_id,origin,active:true});assert.equal((await detail(db,f,project.resource_id)).derived.needs_review,false);assert.equal((await planningProjection(db,f)).conservative.complete,true);
  assert.equal((await db.query('select count(*) from public.journal_entries where space_id=$1',[f.space])).rows[0].count,'2');
 }finally{await db.end();}
});
test('M3 audit: correction of a consumed expense preserves history and makes new availability indeterminate',async()=>{
 const db=await connect();try{const f=await ready(db),g=await planningCommand(db,f,'save_goal','goal',goalBody());const reserve=await planningCommand(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'20000',coverage:[]});
  const expense=await bank(db,f,'10000');const consumed=await planningCommand(db,f,'consume','reserve',{...reserve.body,amount_minor:'10000',consumptions:[{origin:{kind:'bank',entry_id:expense.entry_id},amount_minor:'10000'}]},reserve.resource_id);
  assert.equal((await planningProjection(db,f)).conservative.complete,true);
  await tx(db,f.user,()=>db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),expense.entry_id,'Correção sintética do consumo']));
  const p=await planningProjection(db,f);assert.equal(p.base_minor,'100000');assert.equal(p.conservative.complete,false);assert.equal(p.conservative.budget_minor,null);assert(p.conservative.reasons.includes('RESERVE_CONSUMPTION_REQUIRES_REVIEW'));
  const r=await detail(db,f,reserve.resource_id);assert.equal(r.resource.body.amount_minor,'10000');assert.equal(r.resource.body.consumptions.length,1);assert.equal(r.derived.invalid_consumption_proofs,1);
  await planningCommand(db,f,'release','reserve',{...consumed.body,amount_minor:'0'},reserve.resource_id);assert.equal((await planningProjection(db,f)).conservative.complete,true);assert.equal((await detail(db,f,reserve.resource_id)).derived.invalid_consumption_proofs,1);
 }finally{await db.end();}
});
test('M3 audit: computable cost requires a non-null authorized project before it can occupy an origin',async()=>{
 const db=await connect();try{const f=await ready(db),expense=await bank(db,f);await assert.rejects(planningCommand(db,f,'assign_cost','cost',{project_id:null,origin:{kind:'bank',entry_id:expense.entry_id},active:true}),{code:'22023'});
  assert.equal((await db.query("select count(*) from public.planning_resources where space_id=$1 and kind='cost'",[f.space])).rows[0].count,'0');
 }finally{await db.end();}
});
test('M3 audit: auxiliary proof requires a non-null authorized goal before it can occupy a transfer',async()=>{
 const db=await connect();try{const f=await ready(db),other=await tx(db,f.user,async()=>(await db.query("select public.create_personal_asset_account($1,'Destino sintético','0','2020-01-01') r",[randomUUID()])).rows[0].r);
  const transfer=await tx(db,f.user,async()=>(await db.query("select public.post_personal_movement($1,'transfer',$2,$3,'10000','2020-01-02','Transferência sintética',null) r",[randomUUID(),f.account,other.account_id])).rows[0].r);
  await assert.rejects(planningCommand(db,f,'proof','proof',{goal_id:null,entry_id:transfer.entry_id,active:true}),{code:'22023'});assert.equal((await db.query("select count(*) from public.planning_resources where space_id=$1 and kind='proof'",[f.space])).rows[0].count,'0');
 }finally{await db.end();}
});
for(const engine of ['recurrence','payable'])for(const allocated of ['10000','2500'])test(`M3 audit: ${engine} evidence ${allocated} after the historical horizon cannot erase an obligation inside it`,async()=>{
 const db=await connect();try{const f=await ready(db),factAmount=allocated==='10000'?'10000':'4000';
  const fact=await tx(db,f.user,async()=>(await db.query("select public.post_personal_movement($1,'expense',$2,null,$3,'2020-02-01','Saída posterior ao horizonte sintética',null) r",[randomUUID(),f.account,factAmount])).rows[0].r);
  if(engine==='recurrence'){
   const series=await command(db,f,'C01',{p_terms:terms(f),p_schedule:{frequency:'weekly',anchor_on:'2020-01-03',starts_on:'2020-01-03',ends_before:'2020-01-04'}}),key={series_id:series.changes.series_id,segment_id:series.result.segment_id,ordinal:'0'};
   await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id,allocated)],{mode:'confirmed',amount_minor:'10000'}));
  }else{const payable=await centralCreate(db,f,createData(f,{due_on:'2020-01-03',due:{mode:'confirmed',amount_minor:'10000'}}));await centralCommand(db,f,'allocate',payable.obligation_id,{allocations:[addition(f,fact.entry_id,allocated)],accept_excess:false,reason:'Associação legítima da fixture'});}
  const p=await planningProjection(db,f,{base_on:'2020-01-02',horizon_on:'2020-01-10'});assert.equal(p.historical,true);assert.equal(p.execution_allowed,false);assert.equal(p.conservative.complete,true);assert.equal(p.conservative.budget_minor,'90000');
  const extended=await planningProjection(db,f,{base_on:'2020-01-02',horizon_on:'2020-02-02'});assert.equal(extended.conservative.budget_minor,allocated==='10000'?'90000':'88500');
  assert.equal((await db.query('select count(*) from public.journal_entries where space_id=$1',[f.space])).rows[0].count,'2');
 }finally{await db.end();}
});
