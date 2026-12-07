import {civil,id,invalid,record,text,type Params,type Rpc} from '../ledger/contracts';
import {array,attendance,bool,canonical,context,minor,natural,oneOf,type Attendance,type Context} from '../recurrences/contracts';
import type {OriginReader} from '../recurrences/origins';
export const actionLabels={create:'Criar conta avulsa',revise:'Revisar condições',reschedule:'Reagendar vencimento',due:'Confirmar ou revisar devido',waive:'Dispensar obrigação',rebate:'Abater devido',reopen:'Reabrir dispensa',cancel:'Cancelar acompanhamento',restore:'Restabelecer acompanhamento',allocate:'Vincular pagamentos',release:'Liberar associação',rebind:'Reassociar substituto',close_refund:'Encerrar por estorno integral',preferences:'Preferências de lembretes',reminder:'Reconhecer ou adiar lembrete'} as const;
export type CentralAction=keyof typeof actionLabels;
export interface CentralIntent {action:CentralAction;id:string|null;data:Params;title:string;}
export interface CentralTerms {name:string;direction:'expense';payment:{medium:'bank'|'card';account_id:string|null;card_id:string|null};category_id:string|null;forecast:{mode:'unknown'|'fixed'|'estimated';amount_minor:string|null};}
export interface CentralEvidence {allocation_id:string;amount_minor:string;valid_at_cutoff:boolean;source:Params;}
export interface Payable {
 obligation:{id:string;revision:string;terms:CentralTerms;due_on:string;due_minor:string|null;intent:'active'|'waived'|'cancelled';closure_event_id:string|null};
 attendance:Attendance & {closure_valid:boolean;evidence:CentralEvidence[]};configuration:{pending:boolean;reason:string|null};
}
export interface PayablePage {items:Payable[];next_cursor:Params|null;space_revision:string;context:Context;range:{from:string;to:string};outside:boolean;}
export interface CentralExpected extends Params {space_revision:string;entity_revision:string;}
export interface CentralReview extends Params {arguments:Params;expected:CentralExpected;context:Context;dependencies:Params;proposal:Params;}
export interface CentralPrepared {intent:CentralIntent;expected:CentralExpected;review:CentralReview;}
export interface CentralReceipt extends Params {space_id:string;command:CentralAction;request_id:string;event_id:string;actor_id:string;created_at:string;replayed:boolean;entity_revision:string;space_revision:string;obligation_id:string|null;}
export interface CentralReminder {source:Params & {target:Params;due_on:string;situation_token:string;terminal:boolean;needs_review:boolean};preference:{source_kind:string;enabled:boolean;lead_days:number;overdue:boolean;revision:string};decision:null|{revision:string;seen:boolean;snoozed_until:string|null};evaluation:{eligible:boolean;visible:boolean;reason:string|null;seen:boolean;snoozed:boolean;stale_decision:boolean};}
const nullableId=(v:unknown)=>v===null?null:id(v);
export function centralEnvelope(v:unknown,space:string){const value=record(v);if(value.version!=='1'||id(value.space_id)!==space)throw invalid();return value;}
export function readCentralTerms(value:unknown):CentralTerms {
 const t=record(value),p=record(t.payment),f=record(t.forecast),mode=oneOf(f.mode,['unknown','fixed','estimated']),amount=minor(f.amount_minor,true),medium=oneOf(p.medium,['bank','card']);
 if(t.direction!=='expense'||(mode==='unknown')!==(amount===null)||(amount!==null&&BigInt(amount)>900000000000000n)||(medium==='bank'?p.card_id!==null:p.account_id!==null))throw invalid();
 return{name:text(t.name),direction:'expense',payment:{medium,account_id:nullableId(p.account_id),card_id:nullableId(p.card_id)},category_id:nullableId(t.category_id),forecast:{mode,amount_minor:amount}};
}
export function readPayable(value:unknown,space:string):Payable {
 const v=centralEnvelope(value,space),o=record(v.obligation),a=record(v.attendance),config=record(v.configuration);
 if(id(o.space_id)!==space)throw invalid();const due=minor(o.due_minor,true);if(due!==null&&(BigInt(due)<=0n||BigInt(due)>900000000000000n))throw invalid();
 const intent=oneOf(o.intent,['active','waived','cancelled']);if(intent==='waived'&&due!==null)throw invalid();
 const evidence=array(a.evidence).map(value=>{const e=record(value),s=record(e.source);oneOf(s.kind,['bank','card_purchase']);id(s.canonical_id);civil(s.effective_on);minor(s.amount_minor);bool(s.effective);array(s.descendants);array(s.refunds);return{allocation_id:id(e.allocation_id),amount_minor:minor(e.amount_minor)!,valid_at_cutoff:bool(e.valid_at_cutoff),source:s};});
 if(new Set(evidence.map(e=>e.allocation_id)).size!==evidence.length||natural(o.revision)==='0')throw invalid();
 return{obligation:{id:id(o.id),revision:natural(o.revision),terms:readCentralTerms(o.terms),due_on:civil(o.due_on),due_minor:due,intent,closure_event_id:nullableId(o.closure_event_id)},attendance:{...attendance(a),closure_valid:bool(a.closure_valid),evidence},configuration:{pending:bool(config.pending),reason:config.reason===null?null:text(config.reason)}};
}
export function readPayablePage(value:unknown,space:string):PayablePage {
 const v=centralEnvelope(value,space),coverage=record(v.coverage),p=record(coverage.page),range=record(v.range),outside=record(coverage.overdue_outside),items=array(v.items).map(v=>readPayable(v,space));
 const cursor=v.next_cursor===null?null:record(v.next_cursor),more=bool(p.has_more);
 if(coverage.interval_evaluation!=='complete'||p.complete!==true||p.returned_count!==items.length||more!==(cursor!==null)||range.end_inclusive!==true||new Set(items.map(v=>v.obligation.id)).size!==items.length)throw invalid();
 return{items,next_cursor:cursor,space_revision:natural(v.space_revision),context:context(v.context),range:{from:civil(range.from),to:civil(range.to)},outside:bool(outside.exists)};
}
export function readCentralReminder(value:unknown,space:string):CentralReminder {
 const v=centralEnvelope(value,space),s=record(v.source),p=record(v.preference),e=record(v.evaluation),decision=v.decision===null?null:record(v.decision),target=record(s.target);context(v.context);
 const kind=oneOf(target.kind,['payable','recurrence','invoice']);
 if(kind==='recurrence'){const k=record(target.key);id(k.series_id);id(k.segment_id);natural(k.ordinal);}else{id(target.id);if(kind==='invoice')id(target.card_id);}
 const token=text(s.situation_token);if(!/^[0-9a-f]{32}$/.test(token)||p.source_kind!==kind||typeof p.lead_days!=='number'||!Number.isInteger(p.lead_days)||p.lead_days<0||p.lead_days>365)throw invalid();record(s.material);
 const evaluation={eligible:bool(e.eligible),visible:bool(e.visible),reason:e.reason===null?null:oneOf(e.reason,['review','overdue','upcoming']),seen:bool(e.seen),snoozed:bool(e.snoozed),stale_decision:bool(e.stale_decision)};
 if(evaluation.visible&&(!evaluation.eligible||evaluation.seen||evaluation.snoozed))throw invalid();
 return{source:{...s,target,due_on:civil(s.due_on),situation_token:token,terminal:bool(s.terminal),needs_review:bool(s.needs_review)},preference:{source_kind:kind,enabled:bool(p.enabled),lead_days:p.lead_days,overdue:bool(p.overdue),revision:natural(p.revision)},
  decision:decision?{revision:natural(decision.revision),seen:bool(decision.seen),snoozed_until:decision.snoozed_until===null?null:civil(decision.snoozed_until)}:null,evaluation};
}
export async function prepareCentral(rpc:Rpc,space:string,input:CentralIntent,signal:AbortSignal):Promise<CentralPrepared>{
 const intent=structuredClone(input),ctx=centralEnvelope(await rpc('get_personal_central_context',{},signal),space);let revision='0';
 if(intent.id!==null){id(intent.id);const p=readPayable(await rpc('get_personal_payable',{p_obligation_id:intent.id,p_cutoff:null},signal),space);if(p.obligation.id!==intent.id)throw invalid();revision=p.obligation.revision;}
 else if(intent.action==='preferences'){const p=array(ctx.preferences).map(record).find(p=>p.source_kind===intent.data.source_kind);if(p)revision=natural(p.revision);}
 else if(intent.action==='reminder'){const r=readCentralReminder(await rpc('get_personal_central_reminder',{p_target:intent.data.target},signal),space);if(canonical(r.source.target)!==canonical(intent.data.target))throw invalid();revision=r.decision?.revision??'0';intent.data.situation_token=r.source.situation_token;}
 const expected:CentralExpected={space_revision:natural(ctx.space_revision),entity_revision:revision};
 const raw=record(await rpc('preview_personal_central_command',{p_action:intent.action,p_obligation_id:intent.id,p_data:intent.data,p_expected:expected},signal)),args=record(raw.arguments),normalized=structuredClone(intent.data);
 if(normalized.terms)normalized.terms={...record(normalized.terms),direction:'expense'};
 if(raw.version!=='1'||raw.command!==intent.action||canonical(raw.expected)!==canonical(expected)||canonical(args)!==canonical({obligation_id:intent.id,data:normalized}))throw invalid();
 return{intent,expected,review:{...raw,arguments:args,expected,context:context(raw.context),dependencies:record(raw.dependencies),proposal:record(raw.proposal)}};
}
export async function executeCentral(rpc:Rpc,space:string,p:CentralPrepared,uuid:string,signal:AbortSignal):Promise<CentralReceipt>{
 id(uuid);const args={p_request_id:uuid,p_data:p.intent.data,p_expected:p.expected,p_review:p.review};
 const method=p.intent.action==='preferences'?'set_personal_reminder_preferences':p.intent.action==='reminder'?'set_personal_reminder_state':'mutate_personal_payable';
 const raw=centralEnvelope(await rpc(method,method==='mutate_personal_payable'?{...args,p_action:p.intent.action,p_obligation_id:p.intent.id}:args,signal),space);
 if(id(raw.request_id)!==uuid||raw.command!==p.intent.action||canonical(raw.proposal)!==canonical(p.review.proposal)||canonical(raw.context)!==canonical(p.review.context)
  ||BigInt(natural(raw.entity_revision))!==BigInt(p.expected.entity_revision)+1n||BigInt(natural(raw.space_revision))!==BigInt(p.expected.space_revision)+1n)throw invalid();
 const oid=nullableId(raw.obligation_id);if(p.intent.id!==null&&oid!==p.intent.id)throw invalid();
 const target=record(raw.target_key),table=p.intent.action==='preferences'?'central_reminder_preferences':p.intent.action==='reminder'?'central_reminder_states':'payable_obligations';
 if(raw.target_table!==table||id(target.space_id)!==space)throw invalid();
 if(p.intent.action==='preferences'){if(oid!==null||target.source_kind!==p.intent.data.source_kind)throw invalid();}
 else if(p.intent.action==='reminder'){if(oid!==null||target.source_kind!==record(p.intent.data.target).kind||canonical(JSON.parse(text(target.target_key)))!==canonical(p.intent.data.target))throw invalid();}
 else if(oid===null||id(target.id)!==oid)throw invalid();array(raw.allocation_ids).forEach(id);array(raw.release_ids).forEach(id);
 return{...raw,space_id:space,command:p.intent.action,request_id:uuid,event_id:id(raw.event_id),actor_id:id(raw.actor_id),created_at:text(raw.created_at),replayed:bool(raw.replayed),entity_revision:natural(raw.entity_revision),space_revision:natural(raw.space_revision),obligation_id:oid};
}
export const provesNoCentralReceipt=(e:unknown)=>!!e&&typeof e==='object'&&record(e).code==='55000'&&record(e).message==='CENTRAL_REVIEW_CONFLICT';
export function centralFailure(e:unknown):{kind:'review'|'rejected'|'uncertain';message:string}{const error=e&&typeof e==='object'?record(e):{};
 if(error.message==='CENTRAL_REVIEW_CONFLICT'||error.message==='CENTRAL_CURSOR_CONFLICT')return{kind:'review',message:'Os dados mudaram. Atualize a prévia e confirme novamente.'};
 if(error.message==='CENTRAL_IDEMPOTENCY_CONFLICT')return{kind:'rejected',message:'Este pedido pertence a outra intenção. Confira o histórico; não criaremos outro UUID automaticamente.'};
 if(['22023','42501','23514','23505','55000','54000','0A000'].includes(String(error.code)))return{kind:'rejected',message:'O Financeiro recusou esta decisão. Revise valores, vínculos, ocupação e estado atual; nenhuma confirmação será presumida.'};
 return{kind:'uncertain',message:'Resultado ainda não confirmado. Preserve o pedido original e use a recuperação por replay.'};
}
export function centralOriginReader(rpc:Rpc,space:string):OriginReader{return async(kind,ids,signal)=>{
 ids.forEach(id);if(!ids.length)return[];if(ids.length>30||new Set(ids).size!==ids.length)throw invalid();
 const v=centralEnvelope(await rpc('get_personal_central_origins',{p_kind:kind,p_ids:ids},signal),space);
 const items=array(v.items).map(value=>{const r=record(value);return{canonical_id:id(r.canonical_id),revision:natural(r.revision),current_allocation_id:nullableId(r.current_allocation_id)};});
 if(v.complete!==true||v.kind!==kind||items.length!==ids.length||new Set(items.map(v=>v.canonical_id)).size!==ids.length||!items.every(v=>ids.includes(v.canonical_id)))throw Error('Consulta de origens incompleta. Não é seguro presumir disponibilidade.');return items;
};}
