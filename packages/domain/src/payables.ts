/** A payable is independent: no recurrence series, segment or synthetic ordinal. */
import {parseCivilDate,type ISODate} from './index.ts';
import {validateForecast,validateRecurrenceAmount,type Forecast} from './recurrences.ts';
import type {FinancialOrigin,RefundClosureProof} from './recurrence-attendance.ts';
import {CentralError,centralIdentity,requireCentral,validateCentralClaims,type CentralClaim,type CentralTarget} from './central.ts';

export interface PayableState {
 readonly spaceId:string;readonly id:string;readonly name:string;readonly dueOn:ISODate;
 readonly forecast:Forecast;readonly dueMinor:bigint|null;readonly medium:'bank'|'card';
 readonly expectedResourceId:string|null;readonly intent:'active'|'waived'|'cancelled';
 readonly closureProofs:readonly RefundClosureProof[];
}
export interface PayableOrigin extends FinancialOrigin {readonly resourceId:string;}
export interface PayableAllocation {readonly id:string;readonly obligationId:string;readonly originId:string;readonly amountMinor:bigint;}
export interface PayableContext {
 readonly financialDay:ISODate;readonly cutoff:ISODate;
 readonly origins:readonly PayableOrigin[];readonly allocations:readonly PayableAllocation[];
 readonly releasedIds:readonly string[];readonly activeClaims:readonly CentralClaim[];
 readonly excessAcknowledgement?:Readonly<{dueMinor:bigint;effectiveMinor:bigint;allocationIds:readonly string[]}>;
}
export interface PayablePosition {
 readonly status:'pending'|'partial'|'attended'|'excess'|'needs_review'|'waived'|'closed_by_refund';
 readonly effectiveMinor:bigint;readonly confirmedRemainingMinor:bigint|null;readonly estimatedRemainingMinor:bigint|null;
 readonly excessMinor:bigint|null;readonly cardNetMinor:bigint|null;readonly needsReview:boolean;
 readonly reasons:readonly string[];readonly closureValid:boolean;
}
const target=(s:PayableState):CentralTarget=>({spaceId:s.spaceId,kind:'payable',id:s.id});
const magnitude=(v:bigint)=>v<0n?-v:v;
const unique=(xs:readonly string[])=>new Set(xs).size===xs.length;
function validateState(s:PayableState){
 centralIdentity(target(s));parseCivilDate(s.dueOn);validateForecast(s.forecast);
 requireCentral(typeof s.name==='string'&&s.name===s.name.trim()&&s.name.length>0&&[...s.name].length<=100,'INVALID_PAYABLE_NAME');
 requireCentral(['bank','card'].includes(s.medium)&&['active','waived','cancelled'].includes(s.intent),'INVALID_PAYABLE_STATE');
 if(s.dueMinor!==null)validateRecurrenceAmount(s.dueMinor);
 requireCentral(s.intent!=='waived'||s.dueMinor===null,'INVALID_WAIVER');
}
function assigned(s:PayableState,c:PayableContext){return c.allocations.filter(a=>a.obligationId===s.id&&!c.releasedIds.includes(a.id));}
function compatible(s:PayableState,o:PayableOrigin){return o.spaceId===s.spaceId&&o.effective&&o.invalidReason===null
 && (s.medium==='bank'?o.kind==='expense'&&o.signedMinor<0n:o.kind==='card_purchase'&&o.signedMinor>0n)
 && (s.expectedResourceId===null||s.expectedResourceId===o.resourceId);}
function validRefunds(o:PayableOrigin,c:PayableContext){return o.refunds.filter(r=>r.effective&&r.kind==='refund'&&r.occurredOn<=c.cutoff);}
function closure(s:PayableState,c:PayableContext,allocations:readonly PayableAllocation[]){
 if(s.medium!=='card'||!allocations.length||s.closureProofs.length!==allocations.length||!unique(s.closureProofs.map(p=>p.allocationId)))return false;
 return allocations.every(a=>{const o=c.origins.find(o=>o.id===a.originId&&o.spaceId===s.spaceId),p=s.closureProofs.find(p=>p.allocationId===a.id);
  if(!o||!p||!compatible(s,o)||o.occurredOn>c.cutoff||a.amountMinor>magnitude(o.signedMinor)||!p.obligationClosedConfirmed||!p.unambiguous||!unique(p.refundIds))return false;
  const refunds=validRefunds(o,c);return refunds.reduce((n,r)=>n+r.amountMinor,0n)===magnitude(o.signedMinor)
   &&refunds.length===p.refundIds.length&&refunds.every(r=>p.refundIds.includes(r.id));});
}
export function evaluatePayable(s:PayableState,c:PayableContext):PayablePosition {
 validateState(s);parseCivilDate(c.financialDay);parseCivilDate(c.cutoff);requireCentral(c.cutoff<=c.financialDay,'FUTURE_FINANCIAL_CUTOFF');
 validateCentralClaims(c.activeClaims);requireCentral(unique(c.allocations.map(a=>a.id))&&unique(c.releasedIds),'DUPLICATE_ALLOCATION');
 requireCentral(c.releasedIds.every(id=>c.allocations.some(a=>a.id===id)),'UNKNOWN_RELEASE');
 requireCentral(unique(c.origins.map(o=>JSON.stringify([o.spaceId,o.id]))),'DUPLICATE_ORIGIN');
 for(const o of c.origins){parseCivilDate(o.occurredOn);requireCentral(typeof o.signedMinor==='bigint','INVALID_MONEY');validateRecurrenceAmount(magnitude(o.signedMinor));
  requireCentral(typeof o.effective==='boolean'&&unique(o.refunds.map(r=>r.id)),'INVALID_ORIGIN');
  for(const r of o.refunds){parseCivilDate(r.occurredOn);validateRecurrenceAmount(r.amountMinor);requireCentral(r.purchaseOriginId===o.id,'REFUND_ORIGIN_MISMATCH');}}
 for(const a of c.allocations)validateRecurrenceAmount(a.amountMinor);
 const allocations=assigned(s,c),reasons=new Set<string>();let gross=0n,net:bigint|null=s.medium==='card'?0n:null;
 for(const a of allocations){
  const o=c.origins.find(o=>o.id===a.originId&&o.spaceId===s.spaceId);requireCentral(o,'INCOMPLETE_FINANCIAL_PROJECTION');
  const claim=c.activeClaims.find(x=>x.allocationId===a.id&&centralIdentity(x.target)===centralIdentity(target(s)));
  requireCentral(claim&&claim.canonicalId===o.id&&claim.originKind===(o.kind==='card_purchase'?'card_purchase':'bank'),'INCOMPLETE_OCCUPATION_PROJECTION');
  if(!compatible(s,o)||a.amountMinor>magnitude(o.signedMinor)){reasons.add('EVIDENCE_INVALID');continue;}
  if(o.occurredOn>c.cutoff)continue;gross+=a.amountMinor;
  if(s.medium==='card'){const refund=validRefunds(o,c).reduce((n,r)=>n+r.amountMinor,0n);
   if(refund>magnitude(o.signedMinor)){reasons.add('REFUND_INVALID');net=null;}
   else if(refund>0n){reasons.add('REFUND_REVIEW');if(a.amountMinor!==magnitude(o.signedMinor))net=null;else if(net!==null)net+=a.amountMinor-refund;}
   else if(net!==null)net+=a.amountMinor;}
 }
 const closed=closure(s,c,allocations);if(closed){reasons.delete('REFUND_REVIEW');net=0n;}else if(s.closureProofs.length)reasons.add('CLOSURE_PROOF_INVALID');
 if(s.intent==='waived'&&gross>0n)reasons.add('WAIVER_WITH_EVIDENCE');
 const remaining=s.dueMinor===null?null:s.dueMinor>gross?s.dueMinor-gross:0n;
 const estimated=s.dueMinor===null&&s.forecast.amountMinor!==null?(s.forecast.amountMinor>gross?s.forecast.amountMinor-gross:0n):null;
 const excess=s.dueMinor===null?null:gross>s.dueMinor?gross-s.dueMinor:0n;
 const ack=c.excessAcknowledgement;
 if(excess!==null&&excess>0n&&!(ack&&ack.dueMinor===s.dueMinor&&ack.effectiveMinor===gross&&unique(ack.allocationIds)&&ack.allocationIds.length===allocations.length&&allocations.every(a=>ack.allocationIds.includes(a.id))))reasons.add('EXCESS_REVIEW');
 const needsReview=reasons.size>0,status=needsReview?(excess!==null&&excess>0n?'excess':'needs_review'):closed?'closed_by_refund':s.intent==='waived'?'waived':s.intent!=='active'?'pending':s.dueMinor!==null&&gross>=s.dueMinor?'attended':gross>0n?'partial':'pending';
 return{status,effectiveMinor:gross,confirmedRemainingMinor:remaining,estimatedRemainingMinor:estimated,excessMinor:excess,cardNetMinor:net,needsReview,reasons:[...reasons].sort(),closureValid:closed};
}
export type PayableDecision=
 | Readonly<{kind:'confirm'|'revise'|'rebate';dueMinor:bigint;supplierConfirmed?:boolean}>
 | Readonly<{kind:'waive';supplierConfirmed:boolean}>
 | Readonly<{kind:'cancel'}>
 | Readonly<{kind:'reopen'|'restore';dueMinor:bigint|null}>
 | Readonly<{kind:'close_refund';proofs:readonly RefundClosureProof[]}>;
/** Transition proposal only: authentication/CAS/locks/receipt belong to the database. */
export function transitionPayable(s:PayableState,command:PayableDecision,c:PayableContext):PayableState {
 const position=evaluatePayable(s,{...c,cutoff:c.financialDay});requireCentral(!position.closureValid,'CLOSURE_REQUIRES_REVIEW');
 switch(command.kind){
  case 'confirm':case 'revise':case 'rebate':{
   requireCentral(s.intent==='active'&&(command.kind==='confirm'?s.dueMinor===null:s.dueMinor!==null),'STATE_CONFLICT');validateRecurrenceAmount(command.dueMinor);
   if(command.kind==='rebate')requireCentral(command.supplierConfirmed===true&&s.dueMinor!==null&&command.dueMinor<s.dueMinor,'REDUCTION_CONFIRMATION_REQUIRED');return{...s,dueMinor:command.dueMinor};}
  case 'waive':case 'cancel':
   requireCentral(s.intent==='active'&&position.effectiveMinor===0n&&position.reasons.every(r=>r==='CLOSURE_PROOF_INVALID'),'E0_REQUIRED');
   if(command.kind==='waive'){requireCentral(command.supplierConfirmed===true,'WAIVER_CONFIRMATION_REQUIRED');return{...s,intent:'waived',dueMinor:null,closureProofs:[]};}
   return{...s,intent:'cancelled',closureProofs:[]};
  case 'reopen':case 'restore':requireCentral(s.intent===(command.kind==='reopen'?'waived':'cancelled'),'STATE_CONFLICT');if(command.dueMinor!==null)validateRecurrenceAmount(command.dueMinor);return{...s,intent:'active',dueMinor:command.dueMinor};
  case 'close_refund':{
   requireCentral(s.intent==='active','STATE_CONFLICT');const next={...s,closureProofs:command.proofs};requireCentral(evaluatePayable(next,{...c,cutoff:c.financialDay}).closureValid,'REFUND_PROOF_REQUIRED');return next;}
  default:throw new CentralError('INVALID_PAYABLE_DECISION');
 }
}
