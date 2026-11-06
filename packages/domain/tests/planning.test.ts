import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePlanningMinor,projectPlanning,distributePlanning,suggestPlanning,planPurchase,projectCosts,type ProjectionInput,type PlanningFlow,type PlanningGoal} from '../src/planning.ts';
const uuid=(n:number)=>`00000000-0000-0000-0000-${n.toString().padStart(12,'0')}`;
const goal=(n:number,extra:Partial<PlanningGoal>={}):PlanningGoal=>({id:uuid(n),weight:1,minimumMinor:0n,maximumMinor:null,targetMinor:1000000n,reservedMinor:0n,paused:false,...extra});
const flow=(identity:string,amountMinor:bigint|null,direction:'in'|'out'='out',dueOn='2026-11-10'):PlanningFlow=>({identity,amountMinor,direction,dueOn:dueOn as PlanningFlow['dueOn'],quality:amountMinor===null?'unknown':'estimated',representedBy:null});
const input=(extra:Partial<ProjectionInput>={}):ProjectionInput=>({baseOn:'2026-11-04',horizonOn:'2027-02-01',baseMinor:100000n,marginMinor:0n,flows:[],reserves:[],missing:[],...extra});
test('M3 canonical strings reject numbers, signs, padding and precision loss',()=>{
  assert.equal(parsePlanningMinor('900000000000000'),900000000000000n);
  for(const value of [1,1.1,'01','+1','-1','1.0',' 1','900000000000001',null])assert.throws(()=>parsePlanningMinor(value));
});
test('M3 EX01 bank partial residual is deducted once',()=>{
  const r=projectPlanning(input({baseMinor:96000n,flows:[flow('residual',6000n)]}));assert.equal(r.conservative.at(-1)?.cashMinor,90000n);
});
test('M3 EX02 invoice replaces linked intent and payment is not second consumption',()=>{
  const r=projectPlanning(input({flows:[flow('invoice',30000n),{...flow('subscription',4000n),representedBy:'invoice'}]}));assert.equal(r.conservative.at(-1)?.cashMinor,70000n);
  assert.equal(projectPlanning(input({baseMinor:90000n,flows:[flow('invoice-residual',20000n)]})).conservative.at(-1)?.cashMinor,70000n);
});
test('M3 EX03 scenarios never fund executable reserve from future income',()=>{
  const r=projectPlanning(input({baseMinor:200000n,flows:[flow('rent',100000n),flow('invoice',30000n),flow('salary',250000n,'in','2026-11-05')]}));
  assert.equal(r.conservative.at(-1)?.cashMinor,70000n);assert.equal(r.estimated.at(-1)?.cashMinor,320000n);
  const suggestion=suggestPlanning(r,[goal(1)],'estimated');assert.equal(suggestion.conditional,true);assert.equal(suggestion.conservativeBudgetMinor,70000n);
});
test('M3 EX04 intermediate and same-day outgoing trough cannot be hidden',()=>{
  for(const receivedOn of ['2026-11-10','2026-11-11']){
    const r=projectPlanning(input({baseMinor:10000n,flows:[flow('bill',20000n),flow('income',100000n,'in',receivedOn)]}));
    assert.equal(r.estimatedBudgetMinor,0n);assert.equal(r.estimated.at(-1)?.cashMinor,90000n);
  }
});
test('M3 EX05 margin and undestined reserve reduce distribution, not real cash',()=>{
  const r=projectPlanning(input({marginMinor:10000n,flows:[flow('bill',40000n)],reserves:[{id:uuid(1),amountMinor:20000n,coverage:[]}]}));
  assert.equal(r.conservativeBudgetMinor,30000n);assert.equal(r.conservative.at(-1)?.cashMinor,60000n);
});
test('M3 EX06 virtual reserve coverage releases only in the curve',()=>{
  const data=input({marginMinor:10000n,flows:[flow('bill',30000n)],reserves:[{id:uuid(1),amountMinor:30000n,coverage:[{flowIdentity:'bill',amountMinor:30000n}]}]});
  const r=projectPlanning(data);assert.equal(r.conservativeBudgetMinor,60000n);assert.equal(data.reserves[0].amountMinor,30000n);assert.equal(r.conservative.at(-1)?.reserveMinor,0n);
});
test('M3 reserves can coexist without bank transfers; coverage cannot be reused',()=>{
  assert.equal(projectPlanning(input({reserves:[{id:uuid(1),amountMinor:10000n,coverage:[]},{id:uuid(2),amountMinor:20000n,coverage:[]}]})).conservativeBudgetMinor,70000n);
  assert.throws(()=>projectPlanning(input({flows:[flow('bill',10000n)],reserves:[{id:uuid(1),amountMinor:20000n,coverage:[{flowIdentity:'bill',amountMinor:20000n}]}]})),/COVERAGE/);
});
test('M3 unknown amount, missing margin or unresolved representation fail explicitly',()=>{
  for(const data of [input({flows:[flow('bill',null)]}),input({marginMinor:null}),input({missing:['OVERLAP']})]){
    const r=projectPlanning(data);assert.equal(r.complete,false);assert.equal(r.conservativeBudgetMinor,null);assert.throws(()=>suggestPlanning(r,[goal(1)],'estimated'));
  }
  assert.throws(()=>projectPlanning(input({flows:[{...flow('bill',100n),representedBy:'absent'}]})));
});
test('M3 UUID chronological order is irrelevant to cash ordering',()=>{
  const a=flow(uuid(9),30000n,'out','2026-11-05'),b=flow(uuid(1),50000n,'in','2026-11-20');
  assert.deepEqual(projectPlanning(input({flows:[a,b]})),projectPlanning(input({flows:[b,a]})));
});
test('M3 overdue liabilities press base day but overdue income is not moved to today',()=>{
  const r=projectPlanning(input({flows:[flow('bill',10000n,'out','2026-10-01'),flow('salary',50000n,'in','2026-10-02')]}));
  assert.equal(r.conservativeBudgetMinor,90000n);assert.equal(r.estimated.at(-1)?.cashMinor,90000n);assert.equal(r.conservative.at(-1)?.on,'2026-11-04');
});
test('M3 EX07 exact largest remainders, EX10 binary UUID tie break',()=>{
  assert.deepEqual(distributePlanning(10001n,[goal(1,{weight:3}),goal(2,{weight:2})]).allocations.map(g=>g.amountMinor),[6001n,4000n]);
  assert.deepEqual(distributePlanning(1n,[goal(2),goal(1)]).allocations.map(g=>g.amountMinor),[1n,0n]);
});
test('M3 EX08 caps redistribute and retain explicit residual',()=>{
  const a=goal(1,{weight:3,maximumMinor:5000n}),b=goal(2,{weight:2});
  assert.deepEqual(distributePlanning(10001n,[a,b]).allocations.map(g=>g.amountMinor),[5000n,5001n]);
  assert.equal(distributePlanning(10001n,[a,{...b,maximumMinor:4000n}]).residualMinor,1001n);
});
test('M3 EX09 mandatory minima are atomic; no silent pro rata or cap excess',()=>{
  assert.throws(()=>distributePlanning(10000n,[goal(1,{minimumMinor:6000n}),goal(2,{minimumMinor:5000n})]),/MINIMUM_INFEASIBLE/);
  assert.throws(()=>distributePlanning(10000n,[goal(1,{minimumMinor:6000n,maximumMinor:5000n})]));
  assert.equal(distributePlanning(10000n,[goal(1,{minimumMinor:6000n}),goal(2,{minimumMinor:4000n})]).residualMinor,0n);
});
test('M3 target, pause and reservation are distinct and do not create money',()=>{
  const result=distributePlanning(100n,[goal(1,{paused:true}),goal(2,{targetMinor:80n,reservedMinor:70n}),goal(3,{targetMinor:50n,reservedMinor:60n})]);
  assert.deepEqual(result.allocations.map(g=>g.amountMinor),[0n,10n,0n]);assert.equal(result.residualMinor,90n);
});
test('M3 finite exhaustive allocation conservation, caps and permutation invariance',()=>{
  for(let budget=0n;budget<40n;budget++)for(let w=1;w<=5;w++)for(let cap=0n;cap<=10n;cap++){
    const goals=[goal(1,{weight:w,maximumMinor:cap}),goal(2,{weight:6-w,maximumMinor:13n})];
    const result=distributePlanning(budget,goals);assert.equal(result.allocations.reduce((s,g)=>s+g.amountMinor,0n)+result.residualMinor,budget);
    assert(result.allocations[0].amountMinor<=cap);assert(result.allocations[1].amountMinor<=13n);assert.deepEqual(distributePlanning(budget,[...goals].reverse()),result);
  }
});
test('M3 large exact integer budgets and validation',()=>{
  const r=distributePlanning(900000000000000n,[goal(1,{targetMinor:900000000000000n}),goal(2,{targetMinor:900000000000000n})]);
  assert.equal(r.allocations[0].amountMinor,450000000000000n);
  for(const weight of [0,-1,1.1,1001])assert.throws(()=>distributePlanning(10n,[goal(1,{weight})]));
});
test('M3 EX11 hypothetical installments exact, ordered and independent of ledger',()=>{
  const r=planPurchase(10000n,0n,['2026-11-10','2026-12-10','2027-01-10']);assert.deepEqual(r.map(p=>p.amountMinor),[3334n,3333n,3333n]);
  assert.throws(()=>planPurchase(10000n,0n,['2026-02-30']));assert.throws(()=>planPurchase(10000n,0n,['2026-12-01','2026-11-01']));
});
test('M3 EX14 project costs count purchase consumption once and net legitimate refund',()=>{
  const r=projectCosts([{canonicalId:'purchase',projectId:uuid(1),grossMinor:60000n,refundsMinor:10000n}]);assert.equal(r.get(uuid(1))?.netMinor,50000n);
  assert.throws(()=>projectCosts([{canonicalId:'purchase',projectId:uuid(1),grossMinor:60000n,refundsMinor:0n},{canonicalId:'purchase',projectId:uuid(2),grossMinor:60000n,refundsMinor:0n}]),/COST_ALREADY_ASSIGNED/);
});
test('M3 real civil horizon bound is independent of recurrence calendar',()=>{
  assert.throws(()=>projectPlanning(input({horizonOn:'2028-01-01'})),/HORIZON/);assert.throws(()=>projectPlanning(input({horizonOn:'2026-02-30'})));
});
