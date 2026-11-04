/** S4-B/M3. Pure, exact planning; no clock, IO, ledger writes or authorization. */
import {addMonthsClamped, parseCivilDate, splitInstallments, type ISODate} from './index.ts';

const MAX = 900_000_000_000_000n;
export class PlanningError extends Error {
  readonly code:string;
  constructor(code:string){super(code);this.name='PlanningError';this.code=code;}
}
function requirePlan(value:unknown,code:string):asserts value {if(!value)throw new PlanningError(code);}
function money(value:bigint,positive=false):bigint {
  requirePlan(typeof value==='bigint'&&value>=-MAX&&value<=MAX&&(!positive||value>0n),'INVALID_MONEY');return value;
}
function nonnegative(value:bigint){money(value);requirePlan(value>=0n,'INVALID_MONEY');return value;}
function id(value:string){requirePlan(typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value),'INVALID_ID');return value;}
export function parsePlanningMinor(value:unknown,positive=false):bigint {
  requirePlan(typeof value==='string'&&/^(0|[1-9][0-9]{0,14})$/.test(value),'INVALID_MONEY');
  const result=BigInt(value);return positive?money(result,true):nonnegative(result);
}
export interface PlanningFlow {
  /** Stable canonical identity; adapters must resolve representation before evaluation. */
  readonly identity:string;readonly dueOn:ISODate;readonly amountMinor:bigint|null;
  readonly direction:'out'|'in';readonly quality:'confirmed'|'estimated'|'unknown';
  readonly representedBy:string|null;
}
export interface PlanningReserve {
  readonly id:string;readonly amountMinor:bigint;
  /** Exact portion already destined to a canonical outgoing flow, never a fuzzy match. */
  readonly coverage:readonly Readonly<{flowIdentity:string;amountMinor:bigint}>[];
}
export interface ProjectionInput {
  readonly baseOn:ISODate;readonly horizonOn:ISODate;readonly baseMinor:bigint;
  readonly marginMinor:bigint|null;readonly flows:readonly PlanningFlow[];
  readonly reserves:readonly PlanningReserve[];readonly missing:readonly string[];
}
export interface ProjectionPoint {
  readonly on:ISODate;readonly phase:'base'|'out'|'in';readonly cashMinor:bigint;
  readonly reserveMinor:bigint;readonly availableMinor:bigint|null;
}
export interface PlanningProjection {
  readonly complete:boolean;readonly reasons:readonly string[];
  readonly conservative:readonly ProjectionPoint[];readonly estimated:readonly ProjectionPoint[];
  readonly conservativeBudgetMinor:bigint|null;readonly estimatedBudgetMinor:bigint|null;
}

/** Both curves use the same complete universe; unreceived inflows never fund execution. */
export function projectPlanning(input:ProjectionInput):PlanningProjection {
  parseCivilDate(input.baseOn);parseCivilDate(input.horizonOn);
  requirePlan(input.horizonOn>=input.baseOn&&input.horizonOn<=addMonthsClamped(input.baseOn,12),'INVALID_HORIZON');
  money(input.baseMinor);if(input.marginMinor!==null)nonnegative(input.marginMinor);
  const byId=new Map<string,PlanningFlow>();const reasons=new Set(input.missing);
  if(input.marginMinor===null)reasons.add('MARGIN_REQUIRED');
  for(const flow of input.flows){
    requirePlan(typeof flow.identity==='string'&&flow.identity.length>0&&!byId.has(flow.identity),'DUPLICATE_FLOW');
    parseCivilDate(flow.dueOn);requirePlan(['out','in'].includes(flow.direction)&&['confirmed','estimated','unknown'].includes(flow.quality),'INVALID_FLOW');
    if(flow.amountMinor!==null)nonnegative(flow.amountMinor);
    requirePlan(flow.quality!=='unknown'||flow.amountMinor===null,'INVALID_FLOW');
    byId.set(flow.identity,flow);
  }
  // A represented source is suppressed only by an exact independently present identity.
  for(const flow of byId.values())if(flow.representedBy!==null){
    const replacement=byId.get(flow.representedBy);
    requirePlan(replacement!==undefined&&replacement!==flow&&replacement.representedBy===null&&replacement.direction===flow.direction,'INVALID_REPRESENTATION');
    requirePlan(flow.amountMinor!==null&&replacement.amountMinor!==null&&replacement.amountMinor>=flow.amountMinor,'PARTIAL_REPRESENTATION_REQUIRED');
  }
  const active=[...byId.values()].filter(f=>f.representedBy===null&&f.dueOn<=input.horizonOn);
  for(const f of active)if(f.amountMinor===null)reasons.add('UNKNOWN_AMOUNT');
  const cover=new Map<string,bigint>(),reserveIds=new Set<string>();let reserved=0n;
  for(const reserve of input.reserves){id(reserve.id);requirePlan(!reserveIds.has(reserve.id),'DUPLICATE_RESERVE');reserveIds.add(reserve.id);
    reserved=money(reserved+nonnegative(reserve.amountMinor));let assigned=0n;
    for(const c of reserve.coverage){const flow=byId.get(c.flowIdentity);
      requirePlan(flow?.direction==='out'&&flow.representedBy===null&&flow.amountMinor!==null,'INVALID_RESERVE_COVERAGE');
      const amount=money(c.amountMinor,true);assigned+=amount;
      const total=(cover.get(c.flowIdentity)??0n)+amount;
      requirePlan(total<=flow.amountMinor,'RESERVE_COVERAGE_EXCEEDED');cover.set(c.flowIdentity,total);
    }requirePlan(assigned<=reserve.amountMinor,'RESERVE_COVERAGE_EXCEEDED');
  }
  const days=[...new Set(active.map(f=>f.dueOn<input.baseOn?input.baseOn:f.dueOn))].sort();
  const complete=reasons.size===0;
  function curve(includeIncoming:boolean):ProjectionPoint[]{
    let cash=input.baseMinor,reserve=reserved;
    const result:ProjectionPoint[]=[];
    const point=(on:ISODate,phase:ProjectionPoint['phase'])=>result.push({on,phase,cashMinor:cash,reserveMinor:reserve,
      availableMinor:input.marginMinor===null?null:money(cash-input.marginMinor-reserve)});
    point(input.baseOn,'base');
    for(const day of days){
      const group=active.filter(f=>(f.dueOn<input.baseOn?input.baseOn:f.dueOn)===day);
      for(const f of group.filter(f=>f.direction==='out'))if(f.amountMinor!==null){cash=money(cash-f.amountMinor);reserve-=cover.get(f.identity)??0n;}
      point(day,'out');
      if(includeIncoming){
        for(const f of group.filter(f=>f.direction==='in'))if(f.amountMinor!==null){
          // Overdue income needs an explicitly updated expected date, never moved to today.
          if(f.dueOn<input.baseOn)continue;cash=money(cash+f.amountMinor);
        }
        point(day,'in');
      }
    }return result;
  }
  const conservative=curve(false),estimated=curve(true);
  const budget=(points:readonly ProjectionPoint[])=>{
    if(!complete)return null;
    const minimum=points.reduce((n,p)=>p.availableMinor!==null&&p.availableMinor<n?p.availableMinor:n,MAX);
    return minimum>0n?minimum:0n;
  };
  return{complete,reasons:[...reasons].sort(),conservative,estimated,conservativeBudgetMinor:budget(conservative),estimatedBudgetMinor:budget(estimated)};
}

export interface PlanningGoal {
  readonly id:string;readonly weight:number;readonly minimumMinor:bigint;readonly maximumMinor:bigint|null;
  readonly targetMinor:bigint;readonly reservedMinor:bigint;readonly paused:boolean;
}
export interface PlanningDistribution {
  readonly allocations:readonly Readonly<{goalId:string;amountMinor:bigint}>[];readonly residualMinor:bigint;
}
/** Capped weighted allocation after mandatory minima; exact rational arithmetic. */
export function distributePlanning(budget:bigint,goals:readonly PlanningGoal[]):PlanningDistribution {
  nonnegative(budget);const seen=new Set<string>();
  const entries=goals.map(g=>{
    id(g.id);requirePlan(!seen.has(g.id),'DUPLICATE_GOAL');seen.add(g.id);
    requirePlan(Number.isSafeInteger(g.weight)&&g.weight>=1&&g.weight<=1000&&typeof g.paused==='boolean','INVALID_WEIGHT');
    money(g.targetMinor,true);nonnegative(g.reservedMinor);nonnegative(g.minimumMinor);if(g.maximumMinor!==null)nonnegative(g.maximumMinor);
    const remaining=g.targetMinor>g.reservedMinor?g.targetMinor-g.reservedMinor:0n;
    const cap=g.paused?0n:g.maximumMinor===null?remaining:g.maximumMinor<remaining?g.maximumMinor:remaining;
    const minimum=g.paused||remaining===0n?0n:g.minimumMinor;
    requirePlan(minimum<=cap,'MINIMUM_INFEASIBLE');return{id:g.id,weight:BigInt(g.weight),cap,value:minimum};
  }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  let left=budget-entries.reduce((n,g)=>n+g.value,0n);requirePlan(left>=0n,'MINIMUM_INFEASIBLE');
  while(left>0n){
    const active=entries.filter(g=>g.value<g.cap);if(!active.length)break;
    const sum=active.reduce((n,g)=>n+g.weight,0n);
    const saturated=active.filter(g=>left*g.weight>=(g.cap-g.value)*sum);
    if(saturated.length){for(const g of saturated){left-=g.cap-g.value;g.value=g.cap;}continue;}
    const before=left;const remainders=active.map(g=>{const numerator=before*g.weight;const delta=numerator/sum;g.value+=delta;left-=delta;return{g,remainder:numerator%sum};})
      .sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:a.g.id<b.g.id?-1:1);
    for(const {g} of remainders){if(left===0n)break;if(g.value<g.cap){g.value++;left--;}}
  }
  return{allocations:entries.map(g=>({goalId:g.id,amountMinor:g.value})),residualMinor:left};
}

/** A conditional exploration is informational; executable budget stays conservative. */
export function suggestPlanning(projection:PlanningProjection,goals:readonly PlanningGoal[],scenario:'conservative'|'estimated') {
  requirePlan(scenario==='conservative'||scenario==='estimated','INVALID_SCENARIO');
  const budget=scenario==='estimated'?projection.estimatedBudgetMinor:projection.conservativeBudgetMinor;
  requirePlan(budget!==null,'INCOMPLETE_EVALUATION');
  return{...distributePlanning(budget,goals),scenario,conditional:scenario==='estimated'&&budget>(projection.conservativeBudgetMinor??0n),
    conservativeBudgetMinor:projection.conservativeBudgetMinor,requiresConservativeRevalidation:true as const};
}

/** Exact hypothetical installments; caller supplies real civil due dates/cycle assumptions. */
export function planPurchase(totalMinor:bigint,entryMinor:bigint,dueDates:readonly ISODate[]):readonly Readonly<{dueOn:ISODate;amountMinor:bigint}>[]{
  money(totalMinor,true);nonnegative(entryMinor);requirePlan(entryMinor<totalMinor,'INVALID_ENTRY');
  requirePlan(dueDates.length>0&&dueDates.length<=120,'INVALID_INSTALLMENTS');
  dueDates.forEach((d,i)=>{parseCivilDate(d);requirePlan(i===0||d>=dueDates[i-1],'INVALID_INSTALLMENT_ORDER');});
  return splitInstallments(totalMinor-entryMinor,dueDates.length).map((amountMinor,i)=>({dueOn:dueDates[i],amountMinor}));
}

export interface ProjectCost {readonly canonicalId:string;readonly projectId:string;readonly grossMinor:bigint;readonly refundsMinor:bigint;}
export function projectCosts(costs:readonly ProjectCost[]):ReadonlyMap<string,Readonly<{grossMinor:bigint;refundsMinor:bigint;netMinor:bigint}>> {
  const seen=new Set<string>(),totals=new Map<string,{grossMinor:bigint;refundsMinor:bigint;netMinor:bigint}>();
  for(const c of costs){requirePlan(!seen.has(c.canonicalId),'COST_ALREADY_ASSIGNED');seen.add(c.canonicalId);id(c.projectId);
    nonnegative(c.grossMinor);nonnegative(c.refundsMinor);requirePlan(c.refundsMinor<=c.grossMinor,'INVALID_REFUND');
    const previous=totals.get(c.projectId)??{grossMinor:0n,refundsMinor:0n,netMinor:0n};
    totals.set(c.projectId,{grossMinor:money(previous.grossMinor+c.grossMinor),refundsMinor:money(previous.refundsMinor+c.refundsMinor),netMinor:money(previous.netMinor+c.grossMinor-c.refundsMinor)});
  }return totals;
}
