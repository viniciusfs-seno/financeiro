import assert from 'node:assert/strict';
import test from 'node:test';
import {CentralError,centralIdentity,validateCentralClaims,uniqueCentralItems,evaluateCentralReminder,decideCentralReminder,DEFAULT_REMINDER_PREFERENCE as defaults,type CentralTarget,type ReminderSituation} from '../src/central.ts';
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const payable:CentralTarget={spaceId:id(1),kind:'payable',id:id(2)};
const recurrence:CentralTarget={spaceId:id(1),kind:'recurrence',seriesId:id(2),segmentId:id(3),ordinal:0n};
const invoice:CentralTarget={spaceId:id(1),kind:'invoice',cardId:id(3),id:id(2)};
const situation:ReminderSituation={target:payable,dueOn:'2026-11-10',terminal:false,needsReview:false,token:'material-1'};
const error=(code:string)=>(e:unknown)=>e instanceof CentralError&&e.code===code;
test('CC identity: typed namespaces, spaces and nominal ordinals do not collide',()=>{
  assert.equal(new Set([centralIdentity(payable),centralIdentity(recurrence),centralIdentity(invoice),centralIdentity({...payable,spaceId:id(9)})]).size,4);
  assert.equal(centralIdentity({...recurrence,ordinal:9007199254740993n}),JSON.stringify([id(1),'recurrence',id(2),id(3),'9007199254740993']));
  assert.throws(()=>centralIdentity({...recurrence,ordinal:-1n}),error('INVALID_ORDINAL'));assert.throws(()=>centralIdentity({...payable,id:'arbitrary'}),error('INVALID_ID'));
});
test('CC occupation: one canonical origin cannot serve payable and M1, even with distinct allocations',()=>{
  const first={target:payable,allocationId:id(4),originKind:'bank' as const,canonicalId:id(5)};
  assert.throws(()=>validateCentralClaims([first,{...first,target:recurrence,allocationId:id(6)}]),error('ORIGIN_OCCUPIED'));
  validateCentralClaims([first,{...first,target:{...payable,spaceId:id(9)},allocationId:id(6)}]);
  assert.throws(()=>validateCentralClaims([{...first,target:invoice}]),error('INVOICE_IS_NOT_CONSUMPTION'));
});
test('CC deduplication: identical source delivery collapses, similar descriptions across sources do not',()=>{
  const a={target:payable,revision:'1',description:'Conta',amount:'1000'},b={...a,target:recurrence};
  assert.equal(uniqueCentralItems([a,{...a},b]).length,2);
  assert.equal(uniqueCentralItems([b,{...b}]).length,1);
  assert.throws(()=>uniqueCentralItems([a,{...a,revision:'2'}]),error('CENTRAL_SNAPSHOT_CONFLICT'));
  assert.throws(()=>uniqueCentralItems([a,{...a,amount:'999'}]),error('CENTRAL_SNAPSHOT_CONFLICT'));
});
test('CC reminders: explicit three-day window and overdue do not modify obligation or dates',()=>{
  const frozen=Object.freeze({...situation}),before=structuredClone(frozen);
  assert.equal(evaluateCentralReminder(frozen,defaults,null,'2026-11-06').visible,false);
  assert.equal(evaluateCentralReminder(frozen,defaults,null,'2026-11-07').reason,'upcoming');
  assert.equal(evaluateCentralReminder(frozen,defaults,null,'2026-11-10').visible,true);
  assert.equal(evaluateCentralReminder(frozen,defaults,null,'2026-11-11').reason,'overdue');
  assert.deepEqual(frozen,before);
});
test('CC reminders: seen and snooze belong to material situation, not display name',()=>{
  const seen=decideCentralReminder(situation,'material-1','seen',null,'2026-11-07');
  assert.equal(evaluateCentralReminder(situation,defaults,seen,'2026-11-11').visible,false);
  const changed={...situation,token:'material-2'};
  assert.equal(evaluateCentralReminder(changed,defaults,seen,'2026-11-11').visible,true);
  const snooze=decideCentralReminder(situation,'material-1','snooze','2026-11-09','2026-11-07');
  assert.equal(evaluateCentralReminder(situation,defaults,snooze,'2026-11-08').visible,false);
  assert.equal(evaluateCentralReminder(situation,defaults,snooze,'2026-11-09').visible,true);
  assert.equal(evaluateCentralReminder(changed,defaults,snooze,'2026-11-08').visible,true);
});
test('CC reminders: silence survives new risk; terminal states stop collection alerts but invalid proofs demand review',()=>{
  assert.equal(evaluateCentralReminder({...situation,needsReview:true},{...defaults,enabled:false},null,'2026-11-01').visible,false);
  assert.equal(evaluateCentralReminder({...situation,terminal:true},defaults,null,'2026-11-11').eligible,false);
  assert.equal(evaluateCentralReminder({...situation,terminal:true,needsReview:true},defaults,null,'2026-11-11').reason,'review');
  assert.equal(evaluateCentralReminder(situation,{...defaults,overdue:false},null,'2026-11-11').visible,false);
});
test('CC reminders: stale review, invalid inputs, impossible dates and same-day snooze rejected',()=>{
  assert.throws(()=>decideCentralReminder(situation,'other','seen',null,'2026-11-07'),error('REMINDER_REVIEW_CONFLICT'));
  assert.throws(()=>decideCentralReminder(situation,'material-1','snooze','2026-11-07','2026-11-07'),error('INVALID_SNOOZE'));
  assert.throws(()=>evaluateCentralReminder(situation,{...defaults,leadDays:NaN},null,'2026-11-07'),error('INVALID_REMINDER_PREFERENCE'));
  assert.throws(()=>evaluateCentralReminder(situation,defaults,null,'2026-02-30'));
  assert.equal(evaluateCentralReminder({...situation,dueOn:'1900-01-01'},defaults,null,'1900-01-01').visible,true);
  assert.equal(evaluateCentralReminder({...situation,dueOn:'9999-12-31'},defaults,null,'9999-12-30').visible,true);
});
