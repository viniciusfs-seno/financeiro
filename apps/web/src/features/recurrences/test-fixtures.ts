import type { AccountSnapshot } from '../../auth/contracts';
import type { Params,Rpc } from '../ledger/contracts';
import { methods,type Terms,type CalendarItem,type Command,type Receipt } from './contracts';
export const ids={space:'10000000-0000-4000-8000-000000000001',other:'20000000-0000-4000-8000-000000000001',user:'10000000-0000-4000-8000-000000000002',account:'10000000-0000-4000-8000-000000000003',series:'10000000-0000-4000-8000-000000000004',segment:'10000000-0000-4000-8000-000000000005',version:'10000000-0000-4000-8000-000000000006',event:'10000000-0000-4000-8000-000000000007',allocation:'10000000-0000-4000-8000-000000000008',entry:'10000000-0000-4000-8000-000000000009',line:'10000000-0000-4000-8000-000000000010'};
export const day='2028-01-31',ctx={timezone:'UTC',financial_day:day},key={series_id:ids.series,segment_id:ids.segment,ordinal:'0'};
export const snapshot:AccountSnapshot={space_id:ids.space,space_name:'Espaço fictício M2',timezone:'UTC',as_of:day,total_balance_minor:'0',opening:null,accounts:[{id:ids.account,name:'Conta fictícia',currency:'BRL',balance_minor:'0',archived_at:null}]};
export const terms:Terms={name:'Conta fictícia',direction:'expense',nature:'recurring_bill',payment:{medium:'bank',account_id:ids.account,card_id:null},category_id:null,forecast:{mode:'unknown',amount_minor:null}};
export const schedule={frequency:'monthly',anchor_on:day,starts_on:day,ends_before:null};
export function item():CalendarItem{return{key,nominal_on:day,adjusted_on:day,intent:'active',conditions:structuredClone(terms),due:{mode:'unknown',amount_minor:null},configuration:{pending:false,reason:null},attendance:{state:'pending',gross_effective_minor:'0',net_card_consumption_minor:null,confirmed_remaining_minor:null,estimated_remaining_minor:null,excess_minor:null,needs_review:false,reasons:[],evidence_meaning:'bank_movement'}};}
export function seriesWire(){return{version:'1',context:ctx,space_revision:'1',has_more:false,next_cursor:null,items:[{id:ids.series,space_id:ids.space,revision:'1',lifecycle:'active',versions:[{id:ids.version,space_id:ids.space,series_id:ids.series,series_revision:'1',conditions:structuredClone(terms),configuration:{pending:false,reason:null}}],segments:[{id:ids.segment,space_id:ids.space,series_id:ids.series,frequency:'monthly',anchor_on:day,nominal_start:day,nominal_end:null as string|null,end_ordinal:null,paused_ordinals:'{}'}]}]};}
export function calendarWire(items:CalendarItem[]=[item()]){return{version:'1',context:ctx,space_revision:'1',range:{from:day,to:'2028-04-30'},items,next_cursor:null as Params|null,coverage:{interval_evaluation:'complete',page:{complete:true,has_more:false,returned_count:items.length},overdue_outside:{exists:false}}};}
export function occurrenceWire(){return{...item(),version:'1',revisions:{series:'1',occurrence:'1'},context:{...ctx,cutoff:day,later_revisions:false},closure:{requested_event_id:null as string|null,current_valid:false},evidence:[] as Params[]};}
export function cardsWire(){return{version:1,space_id:ids.space,as_of:day,today:day,horizon:'2028-02-29',from:'2028-01-01',cards:[],cash_minor:'0',cash_flow_minor:'0',consumption_minor:'0',card_consumption_minor:'0',card_obligations_minor:'0',card_credit_minor:'0',projected_cash_minor:'0'};}
export function historyWire(){return{version:'1',context:ctx,next_cursor:null,has_more:false,items:[{id:ids.event,space_id:ids.space,event_type:'series_created',created_at:'2028-01-31T10:00:00Z',created_by:ids.user,operation_id:ids.event,reason:'Decisão fictícia',series_revision:'1'}]};}
export function stubRpc(post?:(params:Params,command:Command)=>Promise<unknown>):Rpc{
 return async(method,p)=>{
  if(method==='list_personal_categories')return{version:1,space_id:ids.space,items:[],next_cursor:null};
  if(method==='get_personal_cards')return cardsWire();
  if(method==='get_personal_recurrence_series')return p.p_series_id?seriesWire():{...seriesWire(),space_revision:'0',items:[]};
  if(method==='get_personal_recurrence_occurrence')return occurrenceWire();
  if(method==='get_personal_recurrence_calendar')return calendarWire();
  if(method==='get_personal_recurrence_history')return historyWire();
  if(method==='preview_personal_recurrence_command'){const args=p.p_arguments as Params;return{version:'1',command:p.p_command,arguments:{...args,p_expected:p.p_expected},context:ctx,dependencies:{proposal:{terms:args.p_terms??terms,schedule:args.p_schedule,first_nominal_on:day}}};}
  const command=(Object.keys(methods) as Command[]).find(c=>methods[c]===method);if(command&&post)return post(p,command);
  throw Error('RPC inesperada no teste: '+method);
 };
}
export function receiptFor(request:Params,command:Command='C01',replayed=false):Receipt {
 const review=request.p_review as Params;
 return{version:'1',command,request_id:String(request.p_request_id),space_id:ids.space,created_by:ids.user,created_at:'2028-01-31T10:00:00Z',replayed,
  revisions:{space:command==='C01'?'1':'2',series:command==='C01'?'1':'2',occurrence:command==='C01'?null:'2'},
  review_context:ctx,changes:{series_id:ids.series,occurrence_key:command==='C01'?null:key,event_ids:[ids.event],allocation_ids:[],release_ids:[],closure_event_id:null},result:{decision:(review.dependencies as Params).proposal}};
}
