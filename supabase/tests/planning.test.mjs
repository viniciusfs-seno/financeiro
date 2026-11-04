import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,bank,command,terms} from './helpers/recurrence.mjs';
import {centralCreate,createData} from './helpers/central.mjs';
import {goalBody,planningPrepare,planningExecute,planningCommand,planningPolicy,planningProjection,planningInvocation} from './helpers/planning.mjs';

async function setup(db,amount='100000'){
 const f=await fixture(db);await tx(db,f.user,async()=>db.query("select public.post_personal_movement($1,'income',$2,null,$3,'2020-01-02','Receita M3 fictícia',null)",[randomUUID(),f.account,amount]));return f;
}
test('M3 local protected installation and table ownership/ACL',async()=>{
 const db=await connect();try{
  const rows=(await db.query("select c.relname,c.relrowsecurity,has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE') dml from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'planning_%'")).rows;
  assert.equal(rows.length,4);assert(rows.every(r=>r.relrowsecurity&&!r.dml));
  const functions=(await db.query("select p.proname,has_function_privilege('anon',p.oid,'EXECUTE') anon,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='private' and p.proname like 'm3_%') or (n.nspname='public' and p.proname like '%personal_planning%')")).rows;
  assert(functions.length>10);assert(functions.every(f=>!f.anon));
 }finally{await db.end();}
});
test('M3 policy/goal/reserve COMMIT is exact and does not post financial money',async()=>{
 const db=await connect();try{const f=await setup(db);const before=(await db.query('select count(*) from public.journal_entries where space_id=$1',[f.space])).rows[0].count;
  await planningPolicy(db,f);const g=await planningCommand(db,f,'save_goal','goal',goalBody());
  await planningCommand(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'20000',coverage:[]});
  const p=await planningProjection(db,f);assert.equal(p.base_minor,'100000');assert.equal(p.conservative.budget_minor,'70000');
  const after=(await db.query('select count(*) from public.journal_entries where space_id=$1',[f.space])).rows[0].count;assert.equal(after,before);
 }finally{await db.end();}
});
test('M3 several virtual reserves coexist in one account without transfer',async()=>{
 const db=await connect();try{const f=await setup(db);await planningPolicy(db,f);const a=await planningCommand(db,f,'save_goal','goal',goalBody());const b=await planningCommand(db,f,'save_goal','goal',goalBody({name:'Segunda meta'}));
  for(const g of [a,b])await planningCommand(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'10000',coverage:[]});
  assert.equal((await planningProjection(db,f)).conservative.budget_minor,'70000');
 }finally{await db.end();}
});
test('M3 replay preserves original decision and divergent payload creates no effect',async()=>{
 const db=await connect();try{const f=await setup(db);const p=await planningPrepare(db,f,'save_goal','goal',goalBody());const request=randomUUID();const a=await planningExecute(db,f,p,request);const b=await planningExecute(db,f,p,request);
  assert.equal(b.replayed,true);assert.deepEqual({...b,replayed:false},a);
  await assert.rejects(planningExecute(db,f,{...p,body:{...p.body,name:'Divergente'}},request),{code:'23505'});
  assert.equal((await db.query("select count(*) from public.planning_resources where space_id=$1 and kind='goal'",[f.space])).rows[0].count,'1');
 }finally{await db.end();}
});
test('M3 stale revision and unknown types reject before writing',async()=>{
 const db=await connect();try{const f=await setup(db);const p=await planningPrepare(db,f,'save_goal','goal',goalBody());await planningExecute(db,f,p);
  await assert.rejects(planningExecute(db,f,p),{code:'55000'});
  for(const change of [{target_minor:1},{target_minor:'01'},{weight:'1'},{weight:1.1},{extra:true},{paused:'false'}])await assert.rejects(planningPrepare(db,f,'save_goal','goal',goalBody(change)),{code:'22023'});
 }finally{await db.end();}
});
test('M3 cross-space references, anon and private access are refused',async()=>{
 const db=await connect();try{const a=await setup(db),b=await setup(db);const goal=await planningCommand(db,b,'save_goal','goal',goalBody());
  await assert.rejects(planningPrepare(db,a,'reserve','reserve',{goal_id:goal.resource_id,account_id:a.account,amount_minor:'1',coverage:[]}),{code:'42501'});
  await tx(db,a.user,async()=>{assert.equal((await db.query('select count(*) from public.planning_resources where space_id=$1',[b.space])).rows[0].count,'0');});
  await assert.rejects(tx(db,a.user,async()=>db.query('select * from private.planning_manifests')),{code:'42501'});
  await db.query('begin');try{await db.query('set local role anon');await assert.rejects(db.query('select public.get_personal_planning_context()'),{code:'42501'});}finally{await db.query('rollback');}
 }finally{await db.end();}
});
test('M3 reservation cannot use estimated future salary as executable coverage',async()=>{
 const db=await connect();try{const f=await setup(db,'10000');await planningPolicy(db,f,{margin_minor:'0'});
  const g=await planningCommand(db,f,'save_goal','goal',goalBody());
  await assert.rejects(planningPrepare(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'10001',coverage:[]}),{code:'55000'});
 }finally{await db.end();}
});
test('M3 immutable history and missing manifest do not permit a bypass',async()=>{
 const db=await connect();try{const f=await setup(db);const g=await planningCommand(db,f,'save_goal','goal',goalBody());
  await assert.rejects(tx(db,f.user,async()=>db.query('update public.planning_resources set revision=revision+1 where space_id=$1 and id=$2',[f.space,g.resource_id])),{code:'42501'});
  await db.query('begin');try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[f.user]);await assert.rejects(db.query('update public.planning_resources set revision=revision+1 where space_id=$1 and id=$2',[f.space,g.resource_id]),{code:'23514'});}finally{await db.query('rollback');}
  await assert.rejects(tx(db,f.user,async()=>db.query('delete from public.planning_events where space_id=$1',[f.space])),{code:'42501'});
 }finally{await db.end();}
});
test('M3 later real expense changes coverage without being blocked by a virtual reserve',async()=>{
 const db=await connect();try{const f=await setup(db);await planningPolicy(db,f);const g=await planningCommand(db,f,'save_goal','goal',goalBody());
  await planningCommand(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'80000',coverage:[]});
  await bank(db,f,'50000');const p=await planningProjection(db,f);assert.equal(p.base_minor,'50000');assert.equal(p.conservative.minimum_minor,'-40000');assert.equal(p.conservative.budget_minor,null);assert.equal(p.conservative.complete,false);assert(p.conservative.reasons.includes('RESERVE_COVERAGE_REQUIRES_REVIEW'));
 }finally{await db.end();}
});

test('M3 conditional salary exploration is distinct from executable conservative distribution',async()=>{
 const db=await connect();try{const f=await setup(db);await planningPolicy(db,f,{margin_minor:'0'});
  const day=(await tx(db,f.user,async()=>(await db.query("select (public.get_personal_planning_context()->'context'->>'financial_day')::date+1 d")).rows[0].d));
  const date=day.toISOString().slice(0,10),end=new Date(day.getTime()+86400000).toISOString().slice(0,10);
  await command(db,f,'C01',{p_terms:{...terms(f),name:'Receita prevista',direction:'income',forecast:{mode:'estimated',amount_minor:'50000'}},p_schedule:{frequency:'weekly',anchor_on:date,starts_on:date,ends_before:end}});
  await centralCreate(db,f,createData(f,{due_on:end,due:{mode:'confirmed',amount_minor:'80000'}}));
  await planningCommand(db,f,'save_goal','goal',goalBody({target_minor:'200000'}));
  const conservative=await tx(db,f.user,async()=>(await db.query('select public.suggest_personal_goal_distribution() r')).rows[0].r);
  const estimated=await tx(db,f.user,async()=>(await db.query("select public.suggest_personal_goal_distribution('estimated') r")).rows[0].r);
  assert.equal(conservative.budget_minor,'20000');assert.equal(estimated.budget_minor,'70000');assert.equal(estimated.conditional,true);
  await assert.rejects(tx(db,f.user,async()=>db.query('select public.preview_personal_goal_distribution($1,$2,$3,$4)',[JSON.stringify(f.account),estimated,{space_revision:'2'},JSON.stringify('Confirmação fictícia')])),{code:'55000'});
 }finally{await db.end();}
});
test('M3 entire distribution and its minima COMMIT atomically in the same account',async()=>{
 const db=await connect();try{const f=await setup(db);await planningPolicy(db,f,{margin_minor:'0'});
  for(const minimum of ['60000','40000'])await planningCommand(db,f,'save_goal','goal',goalBody({target_minor:'200000',minimum_minor:minimum}));
  const p=await tx(db,f.user,async()=>{
   const context=(await db.query('select public.get_personal_planning_context() r')).rows[0].r;
   const suggestion=(await db.query('select public.suggest_personal_goal_distribution() r')).rows[0].r;
   const expected={space_revision:context.space_revision};const reason=JSON.stringify('Distribuição M3 explícita');
   const review=(await db.query('select public.preview_personal_goal_distribution($1,$2,$3,$4) r',[JSON.stringify(f.account),suggestion,expected,reason])).rows[0].r;
   return{suggestion,expected,reason,review};
  });
  const request=randomUUID();const call=()=>tx(db,f.user,async()=>(await db.query('select public.accept_personal_goal_distribution($1,$2,$3,$4,$5,$6) r',[JSON.stringify(request),JSON.stringify(f.account),p.suggestion,p.expected,p.reason,p.review])).rows[0].r);
  const result=await call();assert.equal(result.changes.length,2);assert.deepEqual(result.changes.map(c=>c.body.amount_minor).sort(),['40000','60000']);assert.equal((await call()).replayed,true);
  assert.equal((await planningProjection(db,f)).conservative.budget_minor,'0');
 }finally{await db.end();}
});
test('M3 project costs, hypothetical installments and goal conversion never synthesize money',async()=>{
 const db=await connect();try{const f=await setup(db);await planningPolicy(db,f,{margin_minor:'0'});
  const today=await tx(db,f.user,async()=>(await db.query("select public.get_personal_planning_context()->'context'->>'financial_day' d")).rows[0].d);
  const project=await planningCommand(db,f,'save_project','project',{name:'Viagem fictícia',starts_on:today,ends_on:today,budget_minor:'600000',active:false});
  const purchaseBody={name:'Compra hipotética',total_minor:'10000',entry_minor:'0',entry_on:today,due_dates:[today,today,today],active:false,project_id:project.resource_id,real_origin:null,target:null,medium:'bank',card_id:null};
  const purchase=await planningCommand(db,f,'save_purchase','purchase',purchaseBody);
  const sim=await tx(db,f.user,async()=>(await db.query('select public.simulate_personal_planned_purchase($1,$2,$3) r',[JSON.stringify(purchase.resource_id),JSON.stringify(today),JSON.stringify(today)])).rows[0].r);
  assert.equal(sim.conservative_on,today);assert.equal(sim.no_financial_writes,true);
  const g=await planningCommand(db,f,'convert_purchase','goal',goalBody({purchase_id:purchase.resource_id,project_id:project.resource_id,target_minor:'10000'}));assert(g.resource_id);
  const expense=await bank(db,f,'15000');
  await planningCommand(db,f,'assign_cost','cost',{project_id:project.resource_id,origin:{kind:'bank',entry_id:expense.entry_id},active:true});
  const view=await tx(db,f.user,async()=>(await db.query('select public.get_personal_planning_resource($1) r',[JSON.stringify(project.resource_id)])).rows[0].r);
  assert.equal(view.derived.net_cost_minor,'15000');assert.equal(view.derived.planned_cost_minor,'10000');assert.equal(view.derived.budget_remaining_minor,'585000');
  assert.equal((await planningProjection(db,f)).base_minor,'85000');
 }finally{await db.end();}
});
test('M3 real reserve consumption needs a valid expense; release and simulation preserve different meanings',async()=>{
 const db=await connect();try{const f=await setup(db);await planningPolicy(db,f,{margin_minor:'0'});const g=await planningCommand(db,f,'save_goal','goal',goalBody());
  const reserve=await planningCommand(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'20000',coverage:[]});
  const expense=await bank(db,f,'10000');const body={...reserve.body,amount_minor:'10000',consumptions:[{origin:{kind:'bank',entry_id:expense.entry_id},amount_minor:'10000'}]};
  await planningCommand(db,f,'consume','reserve',body,reserve.resource_id);
  assert.equal((await planningProjection(db,f)).conservative.budget_minor,'80000');
  await assert.rejects(planningPrepare(db,f,'consume','reserve',{...body,amount_minor:'0',consumptions:[...body.consumptions,...body.consumptions]},reserve.resource_id),{code:'55000'});
 }finally{await db.end();}
});
test('M3 deferred COMMIT rejection rolls back resources, events, head, manifest and receipt',async()=>{
 const db=await connect();try{const f=await setup(db);const p=await planningPrepare(db,f,'save_goal','goal',goalBody());
  await assert.rejects(tx(db,f.user,async()=>{
   await db.query(planningInvocation(p));await db.query('reset role');await db.query("update private.planning_manifests set observed='[]' where space_id=$1",[f.space]);
  }),{code:'23514'});
  for(const table of ['planning_resources','planning_heads','planning_events','planning_receipts'])assert.equal((await db.query(`select count(*) from public.${table} where space_id=$1`,[f.space])).rows[0].count,'0');
  assert.equal((await db.query('select count(*) from private.planning_manifests where space_id=$1',[f.space])).rows[0].count,'0');
 }finally{await db.end();}
});
test('M3 resource cursors bind current kind, parent, identity and financial dependencies',async()=>{
 const db=await connect();try{const f=await setup(db);for(let i=0;i<2;i++)await planningCommand(db,f,'save_goal','goal',goalBody({name:'Meta paginada '+i}));
  const page=()=>tx(db,f.user,async()=>(await db.query("select public.get_personal_planning_resources('goal',null,1) r")).rows[0].r);
  const first=await page();assert(first.next_cursor);const next=await tx(db,f.user,async()=>(await db.query("select public.get_personal_planning_resources('goal',$1,1) r",[first.next_cursor])).rows[0].r);assert.notEqual(first.items[0].id,next.items[0].id);
  for(const change of [{after:randomUUID()},{kind:'project'}])await assert.rejects(tx(db,f.user,()=>db.query("select public.get_personal_planning_resources('goal',$1,1)",[{...first.next_cursor,...change}])),{code:'55000'});
  await bank(db,f,'1');await assert.rejects(tx(db,f.user,()=>db.query("select public.get_personal_planning_resources('goal',$1,1)",[first.next_cursor])),{code:'55000'});
 }finally{await db.end();}
});
