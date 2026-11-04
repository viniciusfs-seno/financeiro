import test from 'node:test';
import assert from 'node:assert/strict';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,bank,addition} from './helpers/recurrence.mjs';
import {centralCreate,centralView,centralCommand,centralPrepare,centralExecute} from './helpers/central.mjs';
test('Central exact effects: revising two allocations is independent of release UUID order',async()=>{
 const db=await connect();try{const f=await fixture(db),made=await centralCreate(db,f),facts=[];
  // A bounded real batch supplies an explicit non-sorted permutation. The test
  // MUST establish the adverse order; a favourable random order cannot pass.
  for(let i=0;i<20;i++)facts.push(await bank(db,f,'1000'));
  await centralCommand(db,f,'allocate',made.obligation_id,{allocations:facts.map(fact=>addition(f,fact.entry_id,'1000')),accept_excess:false,reason:'Vinte origens independentes fictícias'});
  const current=await centralView(db,f,made.obligation_id),all=current.attendance.evidence.map(e=>addition(f,e.source.entry_id,'500','0',e.allocation_id));
  const prepared=await centralPrepare(db,f,'allocate',made.obligation_id,{allocations:all,accept_excess:false,reason:'Revisão explícita de magnitudes'}),ordered=prepared.review.proposal.releases;
  const at=ordered.findIndex((id,i)=>i>0&&ordered[i-1]>id);assert.ok(at>0,'Fixture must prove inverted release UUID order, never silently skip the adverse case');
  const ids=[ordered[at-1],ordered[at]],data={allocations:all.filter(a=>ids.includes(a.replaces_allocation_id)),accept_excess:false,reason:'Duas magnitudes com ordem adversa comprovada'};
  const p=await centralPrepare(db,f,'allocate',made.obligation_id,data);assert.deepEqual(p.review.proposal.releases,ids);assert.notDeepEqual(ids,[...ids].sort());
  const money=(await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n;
  let result;try{result=await centralExecute(db,f,'allocate',made.obligation_id,data,p);}catch(error){
   const rolled=await centralView(db,f,made.obligation_id);assert.equal(rolled.attendance.gross_effective_minor,'20000');assert.deepEqual(rolled.attendance.evidence.map(e=>e.allocation_id).sort(),current.attendance.evidence.map(e=>e.allocation_id).sort());
   assert.equal((await db.query('select count(*)::int n from public.payable_allocation_releases where space_id=$1',[f.space])).rows[0].n,0);throw error;
  }assert.deepEqual([...result.release_ids].sort(),[...ids].sort());assert.equal(result.allocation_ids.length,2);
  const after=await centralView(db,f,made.obligation_id);assert.equal(after.attendance.gross_effective_minor,'19000');assert.equal(after.attendance.evidence.length,20);assert.ok(ids.every(id=>!after.attendance.evidence.some(e=>e.allocation_id===id)));
  assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,money);
 }finally{await db.end();}
});
