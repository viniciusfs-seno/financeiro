import {civil,id,invalid,money,record,text,type Page,type Params,type Rpc} from '../ledger/contracts';
import {array,bool,natural} from '../recurrences/contracts';
export type PlanningKind='goal'|'reserve'|'proof'|'purchase'|'project'|'item'|'cost'|'tag'|'policy';
export const planningSourceLabels:Record<string,string>={goal:'Meta',reserve:'Reserva virtual',proof:'Prova auxiliar',purchase:'Compra planejada',project:'Projeto',item:'Item de projeto',cost:'Custo atribuído',tag:'Referência informativa',recurrence:'Recorrência',payable:'Conta avulsa',invoice:'Fatura',ledger:'Movimentação efetiva'};
export interface PlanningResource {id:string;kind:PlanningKind;body:Params;revision:string;}
export interface PlanningContext {space_revision:string;policy:Params|null;day:string;timezone:string;accounts:{id:string;name:string;archived:boolean}[];cards:{id:string;name:string}[];}
export interface Curve {complete:boolean;reasons:string[];budget_minor:string|null;minimum_minor:string|null;points:{on:string;phase:string;cash_minor:string;reserve_minor:string;available_minor:string|null}[];}
export interface Projection {base_on:string;horizon_on:string;base_minor:string;planning_revision:string;conservative:Curve;estimated:Curve;flows:Params[];}
export interface PlanningIntent {action:string;kind:PlanningKind;id:string|null;body:Params;reason:string;}
export interface PreparedPlanning {intent:PlanningIntent;expected:Params;review:Params;}
export const planningEnvelope=(v:unknown,space:string)=>{const p=record(v);if(p.version!=='1'||id(p.space_id)!==space)throw invalid();return p;};
export function readPlanningContext(v:unknown,space:string):PlanningContext {
 const p=planningEnvelope(v,space),c=record(p.context);return{space_revision:natural(p.space_revision),policy:p.policy===null?null:record(p.policy),day:civil(c.financial_day),timezone:text(c.timezone),
  accounts:array(p.accounts).map(v=>{const a=record(v);return{id:id(a.id),name:text(a.name),archived:bool(a.archived)};}),cards:array(p.cards).map(v=>{const c=record(v);return{id:id(c.id),name:text(c.name)};})};
}
export function readResource(v:unknown,space:string):PlanningResource {
 const r=record(v);if(id(r.space_id)!==space||!['goal','reserve','proof','purchase','project','item','cost','tag','policy'].includes(String(r.kind)))throw invalid();
 const body=record(r.body);for(const k of ['target_minor','amount_minor','budget_minor','total_minor','entry_minor','minimum_minor','maximum_minor'])if(body[k]!==undefined&&body[k]!==null&&BigInt(money(body[k]))<0n)throw invalid();
 return{id:id(r.id),kind:r.kind as PlanningKind,body,revision:natural(r.revision)};
}
export function readResourcePage(v:unknown,space:string):Page<PlanningResource>{const p=planningEnvelope(v,space);const coverage=record(p.coverage);if(coverage.page_complete!==true)throw invalid();return{items:array(p.items).map(v=>readResource(v,space)),next_cursor:p.next_cursor===null?null:record(p.next_cursor)};}
function curve(v:unknown):Curve {
 const c=record(v),complete=bool(c.complete),budget=c.budget_minor===null?null:money(c.budget_minor);
 if((!complete&&budget!==null)||(budget!==null&&BigInt(budget)<0n))throw invalid();
 return{complete,reasons:array(c.reasons).map(text),budget_minor:budget,minimum_minor:c.minimum_minor===null?null:money(c.minimum_minor),points:array(c.points).map(v=>{const p=record(v);if(!['base','out','in'].includes(String(p.phase)))throw invalid();return{on:civil(p.on),phase:text(p.phase),cash_minor:money(p.cash_minor),reserve_minor:money(p.reserve_minor),available_minor:p.available_minor===null?null:money(p.available_minor)};})};
}
export function readProjection(v:unknown,space:string):Projection {const p=planningEnvelope(v,space);if(p.no_financial_writes!==true)throw invalid();return{base_on:civil(p.base_on),horizon_on:civil(p.horizon_on),base_minor:money(p.base_minor),planning_revision:natural(p.planning_revision),conservative:curve(p.conservative),estimated:curve(p.estimated),flows:array(p.flows).map(record)};}
export async function preparePlanning(rpc:Rpc,space:string,input:PlanningIntent,signal:AbortSignal):Promise<PreparedPlanning>{
 const intent=structuredClone(input),c=readPlanningContext(await rpc('get_personal_planning_context',{},signal),space);
 let revision='0';if(intent.id){const resource=readResource(planningEnvelope(await rpc('get_personal_planning_resource',{p_resource_id:intent.id},signal),space).resource,space);revision=resource.revision;}
 else if(intent.kind==='policy'&&c.policy){const resource=readResource(planningEnvelope(await rpc('get_personal_planning_resource',{p_resource_id:space},signal),space).resource,space);revision=resource.revision;}
 const expected={space_revision:c.space_revision,resource_revision:revision};
 const review=record(await rpc('preview_personal_planning_command',{p_action:intent.action,p_resource_id:intent.id,p_kind:intent.kind,p_body:intent.body,p_expected:expected,p_reason:intent.reason},signal));
 if(review.version!=='1'||review.action!==intent.action||review.kind!==intent.kind||record(review.context).financial_day!==c.day)throw invalid();
 return{intent,expected,review};
}
function stable(value:unknown):string {if(Array.isArray(value))return '['+value.map(stable).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(record(value)[k])).join(',')+'}';return JSON.stringify(value);}
export function readPlanningReceipt(value:unknown,space:string,prepared:PreparedPlanning,request:string):Params&{replayed:boolean}{
 const r=planningEnvelope(value,space),expectedId=prepared.intent.kind==='policy'?space:prepared.intent.id;
 if(id(r.request_id)!==request||r.action!==prepared.intent.action||r.kind!==prepared.intent.kind||r.no_financial_writes!==true||typeof r.replayed!=='boolean'
  ||(expectedId!==null&&id(r.resource_id).toLowerCase()!==expectedId.toLowerCase())||natural(r.space_revision)==='0'||natural(r.resource_revision)==='0'
  ||stable(r.body)!==stable(prepared.review.body))throw invalid();
 id(r.resource_id);id(r.event_id);id(r.actor_id);text(r.at);return {...r,replayed:bool(r.replayed)};
}
export function readDistributionReceipt(value:unknown,space:string,suggestion:Params,account:string,request:string):Params&{replayed:boolean}{
 const r=planningEnvelope(value,space);id(r.actor_id);text(r.at);natural(r.space_revision);
 if(id(r.request_id)!==request||r.action!=='accept_distribution'||r.no_financial_writes!==true)throw invalid();
 const expected=array(suggestion.allocations).map(record).filter(a=>BigInt(money(a.amount_minor))>0n),changes=array(r.changes).map(record),seen=new Set<string>();
 if(changes.length!==expected.length||!changes.length)throw invalid();
 for(const c of changes){id(c.id);id(c.event_id);if(natural(c.revision)!=='1'||c.kind!=='reserve'||seen.has(id(c.id)))throw invalid();seen.add(id(c.id));const b=record(c.body),a=expected.find(a=>a.goal_id===b.goal_id);
  if(!a||money(b.amount_minor)!==a.amount_minor||id(b.account_id)!==account||array(b.coverage).length||array(b.consumptions).length)throw invalid();
 }
 if(new Set(changes.map(c=>record(c.body).goal_id)).size!==expected.length||id(r.resource_id)!==changes[0].id)throw invalid();
 return {...r,replayed:bool(r.replayed)};
}
export function readGoalSuggestion(value:unknown,space:string,scenario:string):Params{
 const r=planningEnvelope(value,space),budget=BigInt(money(r.budget_minor)),residual=BigInt(money(r.residual_minor)),names=record(r.goal_names),seen=new Set<string>();
 if(r.scenario!==scenario||budget<0n||residual<0n||r.requires_conservative_revalidation!==true)throw invalid();bool(r.conditional);record(r.projection);
 let sum=0n;for(const value of array(r.allocations)){const a=record(value),goal=id(a.goal_id),amount=BigInt(money(a.amount_minor));if(amount<0n||seen.has(goal))throw invalid();text(names[goal]);seen.add(goal);sum+=amount;}
 if(sum+residual!==budget)throw invalid();return r;
}
export function planningFailure(e:unknown):{kind:'review'|'rejected'|'uncertain';message:string}{
 const error=e&&typeof e==='object'?record(e):{},code=String(error.code),message=String(error.message);
 if(code==='54000'&&message==='M3_RESOURCE_CAPACITY_EXCEEDED')return{kind:'rejected',message:'Esta decisão excede o limite técnico de 1.000 registros de planejamento. Nenhum novo registro foi confirmado; os existentes podem ser consultados e revisados.'};
 if(code==='55000'&&['M3_REVISION_CONFLICT','M3_REVIEW_CONFLICT','M3_CURSOR_CONFLICT'].includes(message))return{kind:'review',message:'Os dados mudaram. Consulte uma nova prévia e confirme novamente.'};
 if(['22023','22003','42501','23514','23505','55000','54000','0A000'].includes(code))return{kind:'rejected',message:message.includes('COVERAGE')||message.includes('CAPACITY')?'A cobertura conservadora ou a capacidade não permite esta reserva. Revise contas, obrigações e valores.':'O Financeiro recusou a decisão. Revise valores, referências, limites e condições; nenhum sucesso foi presumido.'};
 return{kind:'uncertain',message:'O resultado do pedido não foi confirmado. Preserve este pedido e recupere com o mesmo identificador.'};
}
export const provesNoPlanningReceipt=(e:unknown)=>!!e&&typeof e==='object'&&record(e).code==='55000'&&record(e).message==='M3_REVIEW_CONFLICT';
