/** Central identities and reminders. No clock, storage, authorization or financial writes. */
import { parseCivilDate, type ISODate } from './index.ts';

export class CentralError extends Error {
  readonly code:string;
  constructor(code:string){super(code);this.name='CentralError';this.code=code;}
}
export function requireCentral(value:unknown,code:string):asserts value {if(!value)throw new CentralError(code);}
function uuid(value:string){requireCentral(typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),'INVALID_ID');return value.toLowerCase();}
export type CentralSource='recurrence'|'payable'|'invoice';
export type CentralTarget=Readonly<{spaceId:string}> & (
  | Readonly<{kind:'recurrence';seriesId:string;segmentId:string;ordinal:bigint}>
  | Readonly<{kind:'payable';id:string}>
  | Readonly<{kind:'invoice';cardId:string;id:string}>);
export function centralIdentity(target:CentralTarget):string {
  const space=uuid(target.spaceId);
  switch(target.kind){
    case 'recurrence': requireCentral(typeof target.ordinal==='bigint'&&target.ordinal>=0n&&target.ordinal<=9223372036854775807n,'INVALID_ORDINAL');return JSON.stringify([space,'recurrence',uuid(target.seriesId),uuid(target.segmentId),target.ordinal.toString()]);
    case 'payable':return JSON.stringify([space,'payable',uuid(target.id)]);
    case 'invoice':return JSON.stringify([space,'invoice',uuid(target.cardId),uuid(target.id)]);
    default:throw new CentralError('INVALID_SOURCE');
  }
}
export interface CentralClaim {
  readonly target:CentralTarget;readonly allocationId:string;
  readonly originKind:'bank'|'card_purchase';readonly canonicalId:string;
}
/** Complete active occupation set; magnitude does not permit a second destination. */
export function validateCentralClaims(claims:readonly CentralClaim[]):void {
  const origins=new Set<string>(),allocations=new Set<string>();
  for(const claim of claims){centralIdentity(claim.target);uuid(claim.allocationId);requireCentral(claim.target.kind!=='invoice','INVOICE_IS_NOT_CONSUMPTION');
    requireCentral(['bank','card_purchase'].includes(claim.originKind),'INVALID_ORIGIN');
    const key=JSON.stringify([uuid(claim.target.spaceId),claim.originKind,uuid(claim.canonicalId)]);
    const allocation=JSON.stringify([uuid(claim.target.spaceId),uuid(claim.allocationId)]);
    requireCentral(!origins.has(key),'ORIGIN_OCCUPIED');requireCentral(!allocations.has(allocation),'DUPLICATE_ALLOCATION');origins.add(key);allocations.add(allocation);
  }
}
/** Only identical source identities collapse. No matching by name, amount or date. */
export function uniqueCentralItems<T extends Readonly<{target:CentralTarget;revision:string}>>(items:readonly T[]):readonly T[]{
  const result=new Map<string,T>();
  for(const item of items){const key=centralIdentity(item.target);const previous=result.get(key);
    const encode=(value:unknown)=>JSON.stringify(value,(_key,v:unknown)=>typeof v==='bigint'?{$bigint:v.toString()}:v);
    requireCentral(!previous||(previous.revision===item.revision&&encode(previous)===encode(item)),'CENTRAL_SNAPSHOT_CONFLICT');result.set(key,item);
  }return [...result.values()];
}
export interface ReminderPreference {readonly enabled:boolean;readonly leadDays:number;readonly overdue:boolean;}
export const DEFAULT_REMINDER_PREFERENCE:ReminderPreference=Object.freeze({enabled:true,leadDays:3,overdue:true});
export interface ReminderSituation {
  readonly target:CentralTarget;readonly dueOn:ISODate;readonly terminal:boolean;readonly needsReview:boolean;
  /** Canonical material state, supplied by the authenticated read model, never a description. */
  readonly token:string;
}
export interface ReminderDecision {readonly token:string;readonly seen:boolean;readonly snoozedUntil:ISODate|null;}
export interface ReminderEvaluation {
  readonly eligible:boolean;readonly visible:boolean;readonly reason:'review'|'overdue'|'upcoming'|null;
  readonly seen:boolean;readonly snoozed:boolean;readonly staleDecision:boolean;
}
export function validateReminderPreference(p:ReminderPreference):void {
  requireCentral(typeof p.enabled==='boolean'&&typeof p.overdue==='boolean'&&Number.isSafeInteger(p.leadDays)&&p.leadDays>=0&&p.leadDays<=365,'INVALID_REMINDER_PREFERENCE');
}
export function evaluateCentralReminder(s:ReminderSituation,p:ReminderPreference,decision:ReminderDecision|null,today:ISODate):ReminderEvaluation {
  centralIdentity(s.target);parseCivilDate(s.dueOn);const now=parseCivilDate(today);validateReminderPreference(p);
  requireCentral(typeof s.terminal==='boolean'&&typeof s.needsReview==='boolean'&&typeof s.token==='string'&&s.token.length>0,'INVALID_SITUATION');
  if(decision){requireCentral(typeof decision.token==='string'&&typeof decision.seen==='boolean','INVALID_REMINDER_DECISION');if(decision.snoozedUntil!==null)parseCivilDate(decision.snoozedUntil);}
  const days=(parseCivilDate(s.dueOn).getTime()-now.getTime())/86400000;
  const reason=s.needsReview?'review':s.terminal?null:days<0?(p.overdue?'overdue':null):days<=p.leadDays?'upcoming':null;
  const matching=decision!==null&&decision.token===s.token;
  const seen=matching&&decision.seen,snoozed=matching&&decision.snoozedUntil!==null&&today<decision.snoozedUntil;
  const eligible=p.enabled&&reason!==null;
  return {eligible,visible:eligible&&!seen&&!snoozed,reason,seen,snoozed,staleDecision:decision!==null&&!matching};
}
/** Seen/snooze acknowledge only the exact situation the person reviewed. */
export function decideCentralReminder(s:ReminderSituation,expectedToken:string,action:'seen'|'snooze',until:ISODate|null,today:ISODate):ReminderDecision {
  centralIdentity(s.target);parseCivilDate(today);requireCentral(s.token===expectedToken,'REMINDER_REVIEW_CONFLICT');
  requireCentral(action==='seen'||action==='snooze','INVALID_REMINDER_ACTION');
  if(action==='seen'){requireCentral(until===null,'INVALID_SNOOZE');return{token:s.token,seen:true,snoozedUntil:null};}
  requireCentral(until!==null,'INVALID_SNOOZE');parseCivilDate(until);requireCentral(until>today,'INVALID_SNOOZE');return{token:s.token,seen:false,snoozedUntil:until};
}
