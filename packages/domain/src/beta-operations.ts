// No legal determination and no expunge executor. Engineering decisions only.
export const incidentClasses=['critical','high','operational'] as const;
export type IncidentClass=typeof incidentClasses[number];
export interface RetentionPolicy { operationalDays:number;exportHours:number;formalIncidentYears:number;legalReviewApproved:boolean }
export const preliminaryRetention:Readonly<RetentionPolicy>=Object.freeze({operationalDays:14,exportHours:24,formalIncidentYears:5,legalReviewApproved:false});
const events=['BACKUP_CAPTURED','RESTORE_VERIFIED','EXPORT_REFUSED','ACCESS_REVOKED','PILOT_SUSPENDED','INCIDENT_OPENED','INCIDENT_CLOSED'] as const;
export interface SafeOperationalEvent {version:1;event:typeof events[number];correlation_id:string;at:string;duration_ms:number|null}
export function safeOperationalEvent(value:unknown):SafeOperationalEvent{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_OPERATIONAL_EVENT');
 const v=value as Record<string,unknown>;
 if(Object.keys(v).sort().join(',')!=='at,correlation_id,duration_ms,event,version'
  ||v.version!==1||!events.includes(v.event as typeof events[number])
  ||typeof v.correlation_id!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v.correlation_id)
  ||typeof v.at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v.at)||!Number.isFinite(Date.parse(v.at))||new Date(v.at).toISOString()!==v.at
  ||(v.duration_ms!==null&&(!Number.isSafeInteger(v.duration_ms)||(v.duration_ms as number)<0)))throw Error('INVALID_OPERATIONAL_EVENT');
 return {version:1,event:v.event as typeof events[number],correlation_id:v.correlation_id,at:v.at,duration_ms:v.duration_ms as number|null};
}
export function retentionDecision(record:{kind:'operational_log'|'export_file'|'formal_incident';created_at:string;hold:boolean},policy:RetentionPolicy,now:string){
 if(!['operational_log','export_file','formal_incident'].includes(record.kind)||typeof record.hold!=='boolean'||typeof policy.legalReviewApproved!=='boolean')throw Error('INVALID_RETENTION_CLASS');
 if(!Number.isInteger(policy.operationalDays)||policy.operationalDays<1||!Number.isInteger(policy.exportHours)||policy.exportHours<1
  ||!Number.isInteger(policy.formalIncidentYears)||policy.formalIncidentYears<5)throw Error('INVALID_RETENTION_POLICY');
 const created=Date.parse(record.created_at),current=Date.parse(now);if(!Number.isFinite(created)||!Number.isFinite(current)||current<created)throw Error('INVALID_RETENTION_DATE');
 if(record.kind==='formal_incident')return {eligible:false,reason:'FORMAL_INCIDENT_REQUIRES_SEPARATE_REVIEW'} as const;
 if(record.hold)return {eligible:false,reason:'PRESERVATION_HOLD'} as const;
 const age=current-created,limit=(record.kind==='export_file'?policy.exportHours:policy.operationalDays*24)*3600000;
 return {eligible:policy.legalReviewApproved&&age>=limit,reason:!policy.legalReviewApproved?'POLICY_NOT_APPROVED':age>=limit?'TECHNICAL_WINDOW_ELAPSED':'WITHIN_WINDOW'} as const;
}
