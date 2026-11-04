import assert from 'node:assert/strict';
import test from 'node:test';
import {evaluatePayable,transitionPayable,type PayableState,type PayableContext,type PayableOrigin} from '../src/payables.ts';
import {CentralError,type CentralClaim} from '../src/central.ts';
import {evaluateRecurrenceAttendance,type AttendanceState} from '../src/recurrence-attendance.ts';
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const state:PayableState={spaceId:id(1),id:id(2),name:'Conserto fictício',dueOn:'2026-11-10',forecast:{mode:'unknown',amountMinor:null},dueMinor:null,medium:'bank',expectedResourceId:null,intent:'active',closureProofs:[]};
const empty:PayableContext={financialDay:'2026-11-02',cutoff:'2026-11-02',origins:[],allocations:[],releasedIds:[],activeClaims:[]};
const origin=(n=3,amount=40n):PayableOrigin=>({id:id(n),spaceId:state.spaceId,resourceId:id(10),kind:'expense',signedMinor:-amount,occurredOn:'2026-11-01',effective:true,invalidReason:null,refunds:[],predecessorIds:[]});
function context(origins:readonly PayableOrigin[]=[origin()],amounts:readonly bigint[]=[40n]):PayableContext {
 const allocations=origins.map((o,i)=>({id:id(100+i),obligationId:state.id,originId:o.id,amountMinor:amounts[i]}));
 const activeClaims:CentralClaim[]=allocations.map((a,i)=>({target:{spaceId:state.spaceId,kind:'payable',id:state.id},allocationId:a.id,originKind:origins[i].kind==='card_purchase'?'card_purchase':'bank',canonicalId:a.originId}));
 return{...empty,origins,allocations,activeClaims};
}
const error=(code:string)=>(e:unknown)=>e instanceof CentralError&&e.code===code;
test('CC payable: unknown and zero V do not create D, E or a financial fact',()=>{
 const unknown=evaluatePayable(state,empty),zero=evaluatePayable({...state,forecast:{mode:'fixed',amountMinor:0n}},empty);
 assert.equal(unknown.estimatedRemainingMinor,null);assert.equal(zero.estimatedRemainingMinor,0n);
 assert.equal(zero.confirmedRemainingMinor,null);assert.equal(zero.effectiveMinor,0n);assert.equal(zero.status,'pending');
});
test('CC payable: D100/E40 -> explicit D40 rebate; reopen has unknown D',()=>{
 const confirmed=transitionPayable(state,{kind:'confirm',dueMinor:100n},empty),c=context();
 assert.equal(evaluatePayable(confirmed,c).confirmedRemainingMinor,60n);assert.equal(evaluatePayable(confirmed,c).status,'partial');
 assert.throws(()=>transitionPayable(confirmed,{kind:'rebate',dueMinor:40n},c),error('REDUCTION_CONFIRMATION_REQUIRED'));
 const rebated=transitionPayable(confirmed,{kind:'rebate',dueMinor:40n,supplierConfirmed:true},c);assert.equal(evaluatePayable(rebated,c).status,'attended');
 assert.throws(()=>transitionPayable(confirmed,{kind:'cancel'},c),error('E0_REQUIRED'));
 const waived=transitionPayable(confirmed,{kind:'waive',supplierConfirmed:true},empty),reopened=transitionPayable(waived,{kind:'reopen',dueMinor:null},empty);
 assert.equal(waived.intent,'waived');assert.equal(reopened.dueMinor,null);assert.equal(evaluatePayable(reopened,empty).status,'pending');
});
test('CC payable: incomplete or invalid evidence is not valid E0 for cancellation or waiver',()=>{
 const c=context();assert.throws(()=>evaluatePayable(state,{...c,origins:[]}),error('INCOMPLETE_FINANCIAL_PROJECTION'));
 assert.throws(()=>evaluatePayable(state,{...c,activeClaims:[]}),error('INCOMPLETE_OCCUPATION_PROJECTION'));
 const invalid={...c,origins:[{...origin(),effective:false,invalidReason:'CORRECTED'}]};
 assert.equal(evaluatePayable(state,invalid).effectiveMinor,0n);assert.equal(evaluatePayable(state,invalid).status,'needs_review');
 assert.throws(()=>transitionPayable(state,{kind:'waive',supplierConfirmed:true},invalid),error('E0_REQUIRED'));
});
test('CC payable: huge aggregates remain exact; excess creates no credit',()=>{
 const c=context(Array.from({length:16},(_,i)=>origin(200+i,900_000_000_000_000n)),Array(16).fill(900_000_000_000_000n));
 const p=evaluatePayable({...state,dueMinor:900_000_000_000_000n},c);
 assert.equal(p.effectiveMinor,14_400_000_000_000_000n);assert.equal(p.excessMinor,13_500_000_000_000_000n);assert.equal(p.confirmedRemainingMinor,0n);assert.equal(p.status,'excess');
});
test('CC payable: transfer, invoice payment and incompatible resource never become evidence',()=>{
 for(const o of [{...origin(),kind:'transfer' as const},{...origin(),kind:'card_payment' as const},{...origin(),resourceId:id(99)}]){
  const p=evaluatePayable({...state,expectedResourceId:id(10)},context([o]));assert.equal(p.status,'needs_review');assert.equal(p.effectiveMinor,0n);
 }
});
test('CC payable LF02: exact allocation set and multiple real refunds, independent of order',()=>{
 const buy=(n:number):PayableOrigin=>({...origin(n),kind:'card_purchase',signedMinor:40n,refunds:[{id:id(n+10),purchaseOriginId:id(n),amountMinor:15n,occurredOn:'2026-11-01',effective:true,kind:'refund'},{id:id(n+20),purchaseOriginId:id(n),amountMinor:25n,occurredOn:'2026-11-02',effective:true,kind:'refund'}]});
 const c=context([buy(3),buy(4)],[40n,40n]),card={...state,medium:'card' as const};
 const proofs=c.allocations.map((a,i)=>({allocationId:a.id,refundIds:c.origins[i].refunds.map(r=>r.id).reverse(),obligationClosedConfirmed:true,unambiguous:true}));
 const closed=transitionPayable(card,{kind:'close_refund',proofs:proofs.toReversed()},c);assert.equal(evaluatePayable(closed,c).status,'closed_by_refund');
 const released={...c,releasedIds:[c.allocations[0].id],activeClaims:c.activeClaims.slice(1)};
 assert.equal(evaluatePayable(closed,released).closureValid,false);assert.ok(evaluatePayable(closed,released).reasons.includes('CLOSURE_PROOF_INVALID'));
 assert.equal(evaluatePayable(closed,{...released,origins:[{...c.origins[0],refunds:[]},c.origins[1]]}).closureValid,false);
 const allReleased={...c,releasedIds:c.allocations.map(a=>a.id),activeClaims:[]};
 const waived=transitionPayable(closed,{kind:'waive',supplierConfirmed:true},allReleased);assert.equal(evaluatePayable(waived,allReleased).status,'waived');assert.equal(closed.closureProofs.length,2);
});
test('CC payable domain and T1 independent oracles agree on V/D/E states without a synthetic series in payable',()=>{
 const key={spaceId:state.spaceId,seriesId:id(50),segmentId:id(51),ordinal:0n};
 for(const due of [null,30n,40n,100n]){
  const c=context(),p=evaluatePayable({...state,dueMinor:due},c),t:AttendanceState={key,direction:'expense',medium:'bank',forecast:state.forecast,dueMinor:due,intent:'active',revisions:[],closureProofs:[]};
  const oracle=evaluateRecurrenceAttendance(t,{financialDay:c.financialDay,cutoff:c.cutoff,origins:c.origins,book:{allocations:c.allocations.map(a=>({id:a.id,key,originId:a.originId,amountMinor:a.amountMinor})),releases:[]}});
  assert.equal(p.status,oracle.status);assert.equal(p.effectiveMinor,oracle.effectiveMinor);assert.equal(p.confirmedRemainingMinor,oracle.confirmedRemainingMinor);
 }
});
test('CC payable: frozen inputs, explicit cutoffs, cancellation and restoration preserve real facts',()=>{
 const s=Object.freeze({...state,dueMinor:100n}),c=Object.freeze({...empty}),before=structuredClone({s,c});
 const cancelled=transitionPayable(s,{kind:'cancel'},c),restored=transitionPayable(cancelled,{kind:'restore',dueMinor:null},c);
 assert.equal(cancelled.dueMinor,100n);assert.equal(restored.intent,'active');assert.equal(restored.dueMinor,null);assert.deepEqual({s,c},before);
 assert.throws(()=>evaluatePayable(s,{...c,cutoff:'2026-11-03'}),error('FUTURE_FINANCIAL_CUTOFF'));
});
