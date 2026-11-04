import {useEffect,useState} from 'react';
import {addMonthsClamped} from '@financeiro/domain';
import {Money} from '../../components/ui';
import {readPayablePage} from '../central/client';
import {readCalendar,keyString} from '../recurrences/contracts';
import {usePage} from '../ledger/usePage';
import type {Params,Rpc} from '../ledger/contracts';
interface Choice {id:string;name:string;on:string;minor:string|null;target:Params;}
function payables(v:unknown,space:string){const p=readPayablePage(v,space);return{items:p.items.filter(i=>i.obligation.intent==='active').map(i=>({id:i.obligation.id,name:i.obligation.terms.name,on:i.obligation.due_on,minor:i.attendance.confirmed_remaining_minor??i.attendance.estimated_remaining_minor,target:{kind:'payable',id:i.obligation.id}})),next_cursor:p.next_cursor};}
function recurrences(v:unknown){const p=readCalendar(v);return{items:p.items.filter(i=>i.intent==='active'&&i.conditions.direction==='expense').map(i=>({id:keyString(i.key),name:i.conditions.name,on:i.adjusted_on,minor:i.attendance.confirmed_remaining_minor??i.attendance.estimated_remaining_minor,target:{kind:'recurrence',key:i.key}})),next_cursor:p.next_cursor};}
export function PlanningTargetPicker({rpc,space,today,value,change,requireTarget}:{rpc:Rpc;space:string;today:string;value:Params|null;change:(v:Params|null)=>void;requireTarget:(v:boolean)=>void}){
 const [kind,setKind]=useState(value?.kind==='recurrence'?'recurrence':value?.kind==='payable'?'payable':'none');
 return <fieldset><legend>Representar uma obrigação já existente</legend><label>Origem da intenção<select value={kind} onChange={e=>{setKind(e.target.value);change(null);requireTarget(e.target.value!=='none');}}><option value="none">Intenção independente, sem obrigação vinculada</option><option value="payable">Conta avulsa</option><option value="recurrence">Ocorrência recorrente ou assinatura</option></select></label>
  {kind!=='none'&&<TargetPage key={kind} rpc={rpc} space={space} today={today} kind={kind} value={value} change={change}/>}
  <p>A referência substitui somente a intenção correspondente na projeção. Ela não confirma D, não paga e não associa evidência financeira. O servidor exige valor e condições compatíveis.</p>
 </fieldset>;
}
function TargetPage({rpc,space,today,kind,value,change}:{rpc:Rpc;space:string;today:string;kind:string;value:Params|null;change:(v:Params|null)=>void}){
 const [from,setFrom]=useState(today),[to,setTo]=useState<string>(addMonthsClamped(today as `${number}-${number}-${number}`,3));
 const page=usePage<Choice>(rpc,kind==='payable'?'get_personal_payables':'get_personal_recurrence_calendar',kind==='payable'?{p_from:null,p_to:null,p_limit:20}:{p_range:{from,to},p_cutoff:null,p_filters:{direction:'expense',financial_state:'pending'},p_page_size:20},space,kind==='payable'?payables:recurrences);
 useEffect(()=>{if(page.error)change(null);},[page.error,change]);
 const selected=JSON.stringify(value);
 return <>{kind==='recurrence'&&<div className="rec-fields"><label>Ocorrências desde<input type="date" value={from} onChange={e=>{change(null);setFrom(e.target.value);}}/></label><label>Ocorrências até, fim exclusivo<input type="date" value={to} onChange={e=>{change(null);setTo(e.target.value);}}/></label></div>}
  {page.loading&&<p role="status">Consultando obrigações…</p>}{page.error&&<p role="alert">Seleção indisponível; a referência foi invalidada. <button type="button" className="text-button" onClick={()=>{change(null);page.reload();}}>Atualizar obrigações</button></p>}
  <fieldset disabled={page.loading||page.error}><legend>Obrigações carregadas, não é lista de pagamentos</legend>{page.items.map(c=><label className="ledger-check" key={c.id}><input type="radio" name="planning-target" checked={JSON.stringify(c.target)===selected} onChange={()=>change(c.target)}/>{c.name} · {c.on} · {c.minor===null?'Valor desconhecido':<Money minor={c.minor}/>}</label>)}</fieldset>{page.next_cursor&&<button type="button" className="text-button" disabled={page.loading} onClick={page.more}>Carregar mais obrigações</button>}{kind==='recurrence'&&<p>Esta seleção é restrita ao intervalo consultado; obrigações anteriores podem existir. Consulte outro intervalo para localizá-las.</p>}
 </>;
}
