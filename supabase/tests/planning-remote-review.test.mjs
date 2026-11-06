import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx} from './helpers/recurrence.mjs';
import {goalBody,planningCommand,planningPolicy,planningProjection} from './helpers/planning.mjs';

async function ready(db){const f=await fixture(db);await tx(db,f.user,()=>db.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Receita sintética',null)",[randomUUID(),f.account]));await planningPolicy(db,f,{margin_minor:'0'});return f;}
const plan=(day,extra={})=>({name:'Plano sintético',total_minor:'10000',entry_minor:'0',entry_on:day,due_dates:[day],active:true,project_id:null,real_origin:null,target:null,medium:'bank',card_id:null,...extra});
const detail=(db,f,id)=>tx(db,f.user,async()=>(await db.query('select public.get_personal_planning_resource($1) r',[JSON.stringify(id)])).rows[0].r);

for(const kind of ['purchase','item'])test(`M3 remote review: ${kind} realized after horizon cannot erase a planned cash outflow inside it`,async()=>{
 const db=await connect();try{const f=await ready(db);let project=null;
  if(kind==='item')project=await planningCommand(db,f,'save_project','project',{name:'Projeto histórico',starts_on:'2020-01-01',ends_on:'2020-02-02',budget_minor:'100000',active:true});
  const fact=await tx(db,f.user,async()=>(await db.query("select public.post_personal_movement($1,'expense',$2,null,'10000','2020-02-01','Realização posterior sintética',null) r",[randomUUID(),f.account])).rows[0].r),origin={kind:'bank',entry_id:fact.entry_id};
  if(project)await planningCommand(db,f,'assign_cost','cost',{project_id:project.resource_id,origin,active:true});
  await planningCommand(db,f,kind==='item'?'save_item':'save_purchase',kind,plan('2020-01-03',{project_id:project?.resource_id??null,real_origin:origin}));
  const p=await planningProjection(db,f,{base_on:'2020-01-02',horizon_on:'2020-01-10'});
  assert.equal(p.conservative.complete,false);assert.equal(p.conservative.budget_minor,null);assert(p.conservative.reasons.includes('REALIZATION_REQUIRES_REVIEW'));assert.equal(p.execution_allowed,false);
  const extended=await planningProjection(db,f,{base_on:'2020-01-02',horizon_on:'2020-02-01'});assert.equal(extended.conservative.complete,true);assert.equal(extended.conservative.budget_minor,'90000');
  assert.equal((await db.query('select count(*) from public.journal_entries where space_id=$1',[f.space])).rows[0].count,'2');
 }finally{await db.end();}
});

test('M3 remote review: a removed installment identity cannot be replaced by a matching item prefix',async()=>{
 const db=await connect();try{const f=await ready(db),day=(await planningProjection(db,f)).base_on;
  const project=await planningCommand(db,f,'save_project','project',{name:'Projeto com agenda revista',starts_on:day,ends_on:day,budget_minor:'100000',active:true});
  const body=plan(day,{total_minor:'80000',due_dates:[day,day],project_id:project.resource_id}),item=await planningCommand(db,f,'save_item','item',body),goal=await planningCommand(db,f,'save_goal','goal',goalBody({project_id:project.resource_id}));
  await planningCommand(db,f,'reserve','reserve',{goal_id:goal.resource_id,account_id:f.account,amount_minor:'40000',coverage:[{identity:'plan:'+item.resource_id+':1',amount_minor:'40000'}]});
  assert.equal((await detail(db,f,project.resource_id)).derived.funding_complete,true);
  await planningCommand(db,f,'save_item','item',{...body,due_dates:[day]},item.resource_id);
  const d=await detail(db,f,project.resource_id);assert.equal(d.derived.needs_review,true);assert.equal(d.derived.funding_complete,false);assert.equal(d.derived.known_funding_gap_minor,null);
  assert((await planningProjection(db,f)).conservative.reasons.includes('RESERVE_DESTINATION_CHANGED'));
 }finally{await db.end();}
});

for(const split of [false,true])test(`M3 remote review: project destination reduction revalidates ${split?'aggregate reserves':'one reserve'} against the exact current flow`,async()=>{
 const db=await connect();try{const f=await ready(db),day=(await planningProjection(db,f)).base_on;
  const project=await planningCommand(db,f,'save_project','project',{name:'Projeto com cobertura',starts_on:day,ends_on:day,budget_minor:'100000',active:true});
  const body=plan(day,{total_minor:'80000',project_id:project.resource_id});const item=await planningCommand(db,f,'save_item','item',body),goal=await planningCommand(db,f,'save_goal','goal',goalBody({project_id:project.resource_id}));
  for(let i=0;i<(split?2:1);i++)await planningCommand(db,f,'reserve','reserve',{goal_id:goal.resource_id,account_id:f.account,amount_minor:split?'40000':'80000',coverage:[{identity:'plan:'+item.resource_id+':0',amount_minor:split?'40000':'80000'}]});
  assert.equal((await detail(db,f,project.resource_id)).derived.funding_complete,true);
  await planningCommand(db,f,'save_item','item',{...body,total_minor:'40000'},item.resource_id);
  const p=await planningProjection(db,f);assert.equal(p.conservative.complete,false);assert(p.conservative.reasons.includes('RESERVE_DESTINATION_CHANGED'));
  const d=await detail(db,f,project.resource_id);assert.equal(d.derived.funding_complete,false);assert.equal(d.derived.needs_review,true);assert.equal(d.derived.known_funding_gap_minor,null);assert.equal(d.derived.reserved_for_project_minor,'80000');
  await planningCommand(db,f,'save_item','item',body,item.resource_id);assert.equal((await detail(db,f,project.resource_id)).derived.funding_complete,true);assert.equal((await planningProjection(db,f)).conservative.complete,true);
  assert.equal((await db.query('select count(*) from public.journal_entries where space_id=$1',[f.space])).rows[0].count,'1');
 }finally{await db.end();}
});
