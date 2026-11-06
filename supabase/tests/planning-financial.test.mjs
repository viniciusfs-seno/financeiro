import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,command,terms,view} from './helpers/recurrence.mjs';
import {centralCreate,createData} from './helpers/central.mjs';
import {goalBody,planningCommand,planningPolicy,planningProjection,planningPrepare} from './helpers/planning.mjs';
import {distributePlanning} from '../../packages/domain/src/planning.ts';
async function ready(db){const f=await fixture(db);await tx(db,f.user,async()=>db.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Receita fictícia',null)",[randomUUID(),f.account]));await planningPolicy(db,f,{margin_minor:'0'});return f;}
async function today(db,f){return tx(db,f.user,async()=>(await db.query("select public.get_personal_planning_context()->'context'->>'financial_day' d")).rows[0].d);}
async function detail(db,f,id){return tx(db,f.user,async()=>(await db.query('select public.get_personal_planning_resource($1) r',[JSON.stringify(id)])).rows[0].r);}
const plan=(day,extra={})=>({name:'Plano fictício',total_minor:'10000',entry_minor:'0',entry_on:day,due_dates:[day],active:true,project_id:null,real_origin:null,target:null,medium:'bank',card_id:null,...extra});
test('M3 SQL allocator agrees with independent bigint domain oracle across constrained quotas',async()=>{
 const db=await connect();try{for(let i=0;i<30;i++){
  const goals=[1,2,3].map(n=>({id:`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`,weight:(i+n)%7+1,minimumMinor:0n,maximumMinor:BigInt((i+n*7)%30),targetMinor:100n,reservedMinor:0n,paused:false}));
  const expected=distributePlanning(BigInt(i+1),goals),input=goals.map(g=>({id:g.id,weight:g.weight,minimum_minor:String(g.minimumMinor),maximum_minor:String(g.maximumMinor),target_minor:String(g.targetMinor),reserved_minor:'0',paused:false}));
  const actual=(await db.query('select private.m3_distribution($1,$2) r',[JSON.stringify(input),String(i+1)])).rows[0].r;
  assert.deepEqual(actual.allocations,expected.allocations.map(a=>({goal_id:a.goalId,amount_minor:String(a.amountMinor)})));assert.equal(actual.residual_minor,String(expected.residualMinor));
 }}finally{await db.end();}
});
test('M3 already represented obligation and planned purchase are not two cash outflows',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);const payable=await centralCreate(db,f,createData(f,{due_on:day,due:{mode:'confirmed',amount_minor:'10000'}}));
  assert.equal((await planningProjection(db,f)).conservative.budget_minor,'90000');
  await planningCommand(db,f,'save_purchase','purchase',plan(day,{target:{kind:'payable',id:payable.obligation_id}}));
  const p=await planningProjection(db,f);assert.equal(p.conservative.budget_minor,'90000');assert.equal(p.flows.length,1);assert(p.flows[0].identity.startsWith('plan:'));
 }finally{await db.end();}
});
test('M3 coverage reserved for an existing cost is deducted once; hypothetical release does not persist',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);const payable=await centralCreate(db,f,createData(f,{due_on:day,due:{mode:'confirmed',amount_minor:'80000'}}));
  const goal=await planningCommand(db,f,'save_goal','goal',goalBody());const reserve=await planningCommand(db,f,'reserve','reserve',{goal_id:goal.resource_id,account_id:f.account,amount_minor:'80000',coverage:[{identity:'payable:'+payable.obligation_id,amount_minor:'80000'}]});
  const p=await planningProjection(db,f);assert.equal(p.conservative.budget_minor,'20000');assert.equal((await detail(db,f,reserve.resource_id)).resource.body.amount_minor,'80000');
 }finally{await db.end();}
});
test('M3 unknown project item is explicit and never creates a complete zero funding gap',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);const project=await planningCommand(db,f,'save_project','project',{name:'Projeto com lacuna',starts_on:day,ends_on:day,budget_minor:'600000',active:true});
  await planningCommand(db,f,'save_item','item',plan(day,{project_id:project.resource_id,total_minor:null}));
  const d=await detail(db,f,project.resource_id);assert.equal(d.derived.planned_cost_minor,null);assert.equal(d.derived.known_funding_gap_minor,null);assert.equal(d.derived.funding_complete,false);assert.equal(d.derived.unknown_items,1);
  const p=await planningProjection(db,f);assert.equal(p.conservative.complete,false);assert.equal(p.conservative.budget_minor,null);
 }finally{await db.end();}
});
test('M3 auxiliary transfer proof is exclusive, non-additive and invalidated by S1 correction',async()=>{
 const db=await connect();try{const f=await ready(db);const second=await tx(db,f.user,async()=>(await db.query("select public.create_personal_asset_account($1,'Destino próprio fictício','0','2020-01-01') r",[randomUUID()])).rows[0].r);
  const destination=second.account_id;assert(destination);await planningPolicy(db,f,{accounts:[f.account,destination],margin_minor:'0'});
  const transfer=await tx(db,f.user,async()=>(await db.query("select public.post_personal_movement($1,'transfer',$2,$3,'20000','2020-01-02','Aporte auxiliar fictício',null)",[randomUUID(),f.account,destination])).rows[0]);
  const entry=transfer.post_personal_movement.entry_id,g=await planningCommand(db,f,'save_goal','goal',goalBody()),other=await planningCommand(db,f,'save_goal','goal',goalBody());
  await planningCommand(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:destination,amount_minor:'20000',coverage:[]});
  const proof=await planningCommand(db,f,'proof','proof',{goal_id:g.resource_id,entry_id:entry,active:true});
  const v=await detail(db,f,g.resource_id);assert.equal(v.derived.reserved_minor,'20000');assert.equal(v.derived.auxiliary_proven_minor,'20000');assert.equal((await planningProjection(db,f)).base_minor,'100000');
  await assert.rejects(planningCommand(db,f,'proof','proof',{goal_id:other.resource_id,entry_id:entry,active:true}),{code:'23505'});
  await tx(db,f.user,async()=>db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),entry,'Correção explícita fictícia']));
  assert.equal((await detail(db,f,proof.resource_id)).derived.valid_at_cutoff,false);assert.equal((await detail(db,f,g.resource_id)).derived.auxiliary_proven_minor,'0');
 }finally{await db.end();}
});
test('M3 S2 consumption and invoice cash remain distinct after payment and refund',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);let revision=0,card=null;
  async function cc(action,data){const r=await tx(db,f.user,async()=>(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),card,String(revision++),action,data])).rows[0].r);if(action==='create')card=r.card_id;return r;}
  await cc('create',{name:'Cartão M3 fictício',closing_day:10,due_day:17});const purchase=await cc('purchase',{amount_minor:'10000',effective_on:day,description:'Consumo único M3'});
  const project=await planningCommand(db,f,'save_project','project',{name:'Projeto S2',starts_on:day,ends_on:day,budget_minor:'60000',active:false});
  await planningCommand(db,f,'assign_cost','cost',{project_id:project.resource_id,origin:{kind:'card_purchase',transaction_id:purchase.transaction_id},active:true});
  assert.equal((await planningProjection(db,f)).conservative.budget_minor,'90000');assert.equal((await detail(db,f,project.resource_id)).derived.net_cost_minor,'10000');
  const agenda=await tx(db,f.user,async()=>(await db.query('select public.get_personal_cards(p_card_id=>$1) r',[card])).rows[0].r);const invoice=agenda.cards[0].agenda.invoices.find(i=>BigInt(i.remaining_minor)>0n);
  await cc('payment',{amount_minor:'5000',effective_on:day,account_id:f.account,invoice_id:invoice.id,description:'Liquidação parcial'});
  const p=await planningProjection(db,f);assert.equal(p.base_minor,'95000');assert.equal(p.conservative.budget_minor,'90000');assert.equal((await detail(db,f,project.resource_id)).derived.net_cost_minor,'10000');
  await cc('refund',{amount_minor:'2000',effective_on:day,purchase_root_id:purchase.transaction_id,description:'Devolução real'});
  const d=await detail(db,f,project.resource_id);assert.equal(d.derived.net_cost_minor,'8000');assert.equal(d.derived.refunds_minor,'2000');assert.equal((await planningProjection(db,f)).base_minor,'95000');
 }finally{await db.end();}
});
test('M3 card intention uses explicit virtual due dates without confirming D or creating a purchase',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);const card=await tx(db,f.user,async()=>(await db.query("select public.mutate_personal_card($1,null,'0','create',$2) r",[randomUUID(),{name:'Cartão de hipótese',closing_day:10,due_day:17}])).rows[0].r);
  const start=new Date(day+'T00:00:00Z');start.setUTCDate(start.getUTCDate()+1);const end=start.toISOString().slice(0,10);
  const made=await command(db,f,'C01',{p_terms:{...terms(f),payment:{medium:'card',account_id:null,card_id:card.card_id},forecast:{mode:'unknown',amount_minor:null}},p_schedule:{frequency:'weekly',anchor_on:day,starts_on:day,ends_before:end}});
  const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
  // Resolve the immutable segment through the authenticated series query when receipt shape differs.
  if(!key.segment_id)key.segment_id=(await db.query('select id from public.recurrence_segments where space_id=$1 and series_id=$2',[f.space,key.series_id])).rows[0].id;
  assert.equal((await planningProjection(db,f)).conservative.budget_minor,null);
  await planningCommand(db,f,'save_purchase','purchase',plan(day,{medium:'card',card_id:card.card_id,target:{kind:'recurrence',key}}));
  assert.equal((await planningProjection(db,f)).conservative.budget_minor,'90000');assert.equal((await view(db,f,key)).due.amount_minor,null);
  assert.equal((await db.query("select count(*) from public.card_transactions where space_id=$1 and kind='purchase'",[f.space])).rows[0].count,'0');
 }finally{await db.end();}
});
test('M3 conversion identity cannot be detached and reused for another goal',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);const p=await planningCommand(db,f,'save_purchase','purchase',plan(day,{active:false}));
  const g=await planningCommand(db,f,'convert_purchase','goal',goalBody({purchase_id:p.resource_id}));
  await assert.rejects(planningPrepare(db,f,'save_goal','goal',goalBody(),g.resource_id),{code:'55000'});
  await assert.rejects(planningCommand(db,f,'convert_purchase','goal',goalBody({purchase_id:p.resource_id})),{code:'23505'});
 }finally{await db.end();}
});
test('M3 project item conversion uses the same stable exclusive intent identity as standalone purchase',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);const project=await planningCommand(db,f,'save_project','project',{name:'Projeto de conversão',starts_on:day,ends_on:day,budget_minor:'600000',active:false});
  const item=await planningCommand(db,f,'save_item','item',plan(day,{project_id:project.resource_id,active:false}));
  const converted=await planningCommand(db,f,'convert_purchase','goal',goalBody({purchase_id:item.resource_id,project_id:project.resource_id}));assert.equal(converted.body.purchase_id,item.resource_id);
  await assert.rejects(planningCommand(db,f,'convert_purchase','goal',goalBody({purchase_id:item.resource_id})),{code:'23505'});
 }finally{await db.end();}
});
test('M3 project financing cannot claim funds earmarked for a different obligation as complete',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);
  const project=await planningCommand(db,f,'save_project','project',{name:'Projeto com destinação divergente',starts_on:day,ends_on:day,budget_minor:'600000',active:false});
  await planningCommand(db,f,'save_item','item',plan(day,{project_id:project.resource_id,total_minor:'80000',active:false}));
  const payable=await centralCreate(db,f,createData(f,{due_on:day,due:{mode:'confirmed',amount_minor:'80000'}}));
  const goal=await planningCommand(db,f,'save_goal','goal',goalBody({project_id:project.resource_id}));
  await planningCommand(db,f,'reserve','reserve',{goal_id:goal.resource_id,account_id:f.account,amount_minor:'80000',coverage:[{identity:'payable:'+payable.obligation_id,amount_minor:'80000'}]});
  const d=await detail(db,f,project.resource_id);assert.equal(d.derived.funding_complete,false);assert.equal(d.derived.known_funding_gap_minor,null);assert.equal(d.derived.needs_review,true);
 }finally{await db.end();}
});
test('M3 purchase simulation preserves the identity of its already covered cash schedule',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);const purchase=await planningCommand(db,f,'save_purchase','purchase',plan(day,{total_minor:'80000'}));
  const goal=await planningCommand(db,f,'save_goal','goal',goalBody());
  const reserve=await planningCommand(db,f,'reserve','reserve',{goal_id:goal.resource_id,account_id:f.account,amount_minor:'80000',coverage:[{identity:'plan:'+purchase.resource_id+':0',amount_minor:'80000'}]});
  const sim=await tx(db,f.user,async()=>(await db.query('select public.simulate_personal_planned_purchase($1,$2,$3) r',[JSON.stringify(purchase.resource_id),JSON.stringify(day),JSON.stringify(day)])).rows[0].r);
  assert.equal(sim.conservative_on,day);assert.equal(sim.evaluation_complete,true);assert.equal((await detail(db,f,reserve.resource_id)).resource.body.amount_minor,'80000');
 }finally{await db.end();}
});
test('M3 invoice cash payment can consume a reserve but never becomes a second project cost',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f),g=await planningCommand(db,f,'save_goal','goal',goalBody());
  const reserve=await planningCommand(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'10000',coverage:[]});
  let revision=0,card=null;const cc=async(action,data)=>{const r=await tx(db,f.user,async()=>(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),card,String(revision++),action,data])).rows[0].r);card??=r.card_id;return r;};
  await cc('create',{name:'Cartão de consumo de reserva',closing_day:10,due_day:17});await cc('purchase',{amount_minor:'10000',effective_on:day});
  const agenda=await tx(db,f.user,async()=>(await db.query('select public.get_personal_cards(p_card_id=>$1) r',[card])).rows[0].r);const invoice=agenda.cards[0].agenda.invoices.find(i=>BigInt(i.remaining_minor)>0n);
  const payment=await cc('payment',{amount_minor:'10000',effective_on:day,account_id:f.account,invoice_id:invoice.id,description:'Liquidação de fatura'});
  const entry=(await db.query("select entry_id from public.card_transactions where space_id=$1 and id=$2",[f.space,payment.transaction_id])).rows[0]?.entry_id;
  assert(entry);await planningCommand(db,f,'consume','reserve',{...reserve.body,amount_minor:'0',consumptions:[{origin:{kind:'bank',entry_id:entry},amount_minor:'10000'}]},reserve.resource_id);
  assert.equal((await planningProjection(db,f)).base_minor,'90000');const project=await planningCommand(db,f,'save_project','project',{name:'Sem consumo duplicado',starts_on:day,ends_on:day,budget_minor:'10000',active:false});
  await assert.rejects(planningCommand(db,f,'assign_cost','cost',{project_id:project.resource_id,origin:{kind:'bank',entry_id:entry},active:true}),{code:'42501',message:'M3_RESOURCE_NOT_AVAILABLE'});
 }finally{await db.end();}
});
test('M3 exclusive project cost and informational tag stay separate across release and S1 correction',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f);const projects=[];
  for(let i=0;i<2;i++)projects.push(await planningCommand(db,f,'save_project','project',{name:'Projeto de custo '+i,starts_on:day,ends_on:day,budget_minor:'100000',active:false}));
  const expense=await tx(db,f.user,async()=>(await db.query("select public.post_personal_movement($1,'expense',$2,null,'10000','2020-01-02','Custo exclusivo fictício',null)",[randomUUID(),f.account])).rows[0].post_personal_movement);
  const origin={kind:'bank',entry_id:expense.entry_id},body={project_id:projects[0].resource_id,origin,active:true};const cost=await planningCommand(db,f,'assign_cost','cost',body);
  await assert.rejects(planningCommand(db,f,'assign_cost','cost',{...body,project_id:projects[1].resource_id}),{code:'23505'});
  await planningCommand(db,f,'tag','tag',{...body,project_id:projects[1].resource_id});assert.equal((await detail(db,f,projects[1].resource_id)).derived.net_cost_minor,'0');
  await planningCommand(db,f,'release_cost','cost',{...cost.body,active:false},cost.resource_id);await planningCommand(db,f,'assign_cost','cost',{...body,project_id:projects[1].resource_id});
  assert.equal((await detail(db,f,projects[0].resource_id)).derived.net_cost_minor,'0');assert.equal((await detail(db,f,projects[1].resource_id)).derived.net_cost_minor,'10000');
  await tx(db,f.user,async()=>db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),expense.entry_id,'Correção do custo fictício']));
  const result=await detail(db,f,projects[1].resource_id);assert.equal(result.derived.net_cost_minor,'0');assert.equal(result.derived.needs_review,true);assert.equal(result.derived.known_funding_gap_minor,null);
 }finally{await db.end();}
});
test('M3 historical cash cut, selected-pool transfers and future income reconcile without double counting',async()=>{
 const db=await connect();try{const f=await ready(db);const other=await tx(db,f.user,async()=>(await db.query("select public.create_personal_asset_account($1,'Conta de recorte','0','2020-01-01') r",[randomUUID()])).rows[0].r);
  await tx(db,f.user,async()=>db.query("select public.post_personal_movement($1,'transfer',$2,$3,'20000','2020-01-03','Transferência própria do recorte',null)",[randomUUID(),f.account,other.account_id]));
  for(const [kind,amount,on] of [['expense','10000','2020-01-04'],['income','70000','2020-01-05']])await tx(db,f.user,async()=>db.query('select public.post_personal_movement($1,$2,$3,null,$4,$5,$6,null)',[randomUUID(),kind,f.account,amount,on,'Fluxo fictício do recorte']));
  await planningPolicy(db,f,{accounts:[f.account,other.account_id],margin_minor:'0'});const query={base_on:'2020-01-02',horizon_on:'2020-01-06'},p=await planningProjection(db,f,query);
  assert.equal(p.base_minor,'100000');assert.equal(p.historical,true);assert.equal(p.execution_allowed,false);assert.equal(p.flows.length,2);assert.equal(p.conservative.budget_minor,'90000');assert.equal(p.estimated.points.at(-1).cash_minor,'160000');
  await planningPolicy(db,f,{accounts:[f.account],margin_minor:'0'});const outside=await planningProjection(db,f,query);assert.equal(outside.base_minor,'100000');assert.equal(outside.conservative.budget_minor,'70000');assert.equal(outside.flows.length,3);
  assert.equal(outside.flows.filter(x=>x.source.movement_kind==='transfer').length,1);
 }finally{await db.end();}
});
test('M3 goal and project expose lost reserve coverage and excluded liquidity without inventing progress',async()=>{
 const db=await connect();try{const f=await ready(db),day=await today(db,f),project=await planningCommand(db,f,'save_project','project',{name:'Cobertura revisável',starts_on:day,ends_on:day,budget_minor:'100000',active:false});
  await planningCommand(db,f,'save_item','item',plan(day,{project_id:project.resource_id,total_minor:'80000',active:false}));const goal=await planningCommand(db,f,'save_goal','goal',goalBody({project_id:project.resource_id}));
  await planningCommand(db,f,'reserve','reserve',{goal_id:goal.resource_id,account_id:f.account,amount_minor:'80000',coverage:[]});
  await tx(db,f.user,()=>db.query("select public.post_personal_movement($1,'expense',$2,null,'50000','2020-01-03','Saída real posterior à reserva',null)",[randomUUID(),f.account]));
  const uncovered=await detail(db,f,goal.resource_id);assert.equal(uncovered.derived.reserved_minor,'80000');
  await tx(db,f.user,()=>db.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-04','Cobertura restabelecida por fato real',null)",[randomUUID(),f.account]));
  const other=await tx(db,f.user,async()=>(await db.query("select public.create_personal_asset_account($1,'Conta fora da reserva','0','2020-01-01') r",[randomUUID()])).rows[0].r);await planningPolicy(db,f,{accounts:[other.account_id],margin_minor:'0'});
  const excluded=await detail(db,f,project.resource_id);assert.deepEqual([uncovered.derived.needs_review??false,excluded.derived.funding_complete],[true,false]);assert.equal(excluded.derived.known_funding_gap_minor,null);
 }finally{await db.end();}
});
