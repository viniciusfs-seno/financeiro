import {SessionDecisionHost,useSessionDecisions} from '../operations/SessionDecisionHost';
import { createContext, useContext, type ReactNode } from 'react';
import type { Rpc } from '../ledger/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { recurrenceNominalOn,type Schedule } from '@financeiro/domain';
import { array, commandLabels, readTerms } from './contracts';
import { bindRequest, execute, failure, prepare, provesNoOriginalReceipt, type Intent, type Prepared } from './client';

interface Draft { title:string;form:(submit:(intent:Intent)=>void)=>ReactNode;returnFocus?:HTMLElement }
interface Operations { open:(draft:Draft)=>void;revision:number;pending:boolean }
const Context=createContext<Operations|null>(null);
export function useRecurrenceOperations(){const c=useContext(Context);if(!c)throw Error('Operações de recorrências indisponíveis');return c;}

export function Preview({prepared}:{prepared:Prepared}){
 const p=prepared.review.dependencies.proposal,terms=p.terms?readTerms(p.terms):null;
 const samples:string[]=[];const raw=p.schedule??p.schedule_after;
 if(raw&&typeof raw==='object'){
  const s=raw as Record<string,string|null>,schedule:Schedule={frequency:s.frequency as Schedule['frequency'],anchorOn:s.anchor_on as Schedule['anchorOn'],startsOn:s.starts_on as Schedule['startsOn'],endsBefore:s.ends_before as Schedule['endsBefore']};
  for(let n=0;n<6;n++){try{const d=recurrenceNominalOn(schedule,BigInt(n));if(!d)break;samples.push(d);}catch{break;}}
 }
 return <section className="rec-review" aria-label="Prévia da decisão"><h3>Confira os efeitos</h3><h4>{commandLabels[prepared.intent.command]}</h4>
  {typeof prepared.args.p_reason==='string'&&<p>Motivo: {prepared.args.p_reason}</p>}
  <p>Consulta em {civilLabel(prepared.review.context.financial_day)} · {prepared.review.context.timezone}. A prévia não reserva capacidade e não grava.</p>
  {terms&&<><p><strong>{terms.name}</strong> · {terms.direction==='income'?'Receita':'Despesa'} · {terms.nature==='subscription'?'Assinatura':'Conta recorrente'}</p><p>Previsto: {terms.forecast.amount_minor===null?'Desconhecido':<><Money minor={terms.forecast.amount_minor}/>{terms.forecast.mode==='estimated'?' (estimativa)':' (fixo)'}</>}</p></>}
  {typeof p.first_nominal_on==='string'&&<p>Primeira ocorrência nominal: {civilLabel(p.first_nominal_on)}</p>}
  {samples.length>0&&<><h4>Exemplos do calendário nominal</h4><ul>{samples.map(d=><li key={d}>{civilLabel(d)}</li>)}</ul><p>Até seis exemplos calculados pelo domínio puro com a grade da prévia. Não são lançamentos ou ocorrências gravadas.</p></>}
  {typeof p.cutoff_on==='string'&&<p>Corte nominal: {civilLabel(p.cutoff_on)} · ordinal inicial {String(p.from_ordinal)}</p>}
  {'due_after_minor' in p&&<p>Devido após esta decisão: {p.due_after_minor===null?'Desconhecido':<Money minor={String(p.due_after_minor)}/>}</p>}
  {'effective_after_minor' in p&&<p>Evidência efetiva considerada: <Money minor={String(p.effective_after_minor)}/></p>}
  {typeof p.adjusted_after_on==='string'&&<p>Data ajustada: {civilLabel(p.adjusted_after_on)}</p>}
  {typeof p.lifecycle_action==='string'&&<p>Ação: {p.lifecycle_action==='pause'?'Pausar':p.lifecycle_action==='resume'?'Retomar':'Cancelar'}</p>}
  {typeof p.intent_after==='string'&&<p>Situação operacional após a decisão: {p.intent_after==='waived'?'Dispensada':p.intent_after==='active'?'Ativa, com atendimento sujeito às evidências e ao devido':p.intent_after==='paused'?'Pausada':'Cancelada individualmente'}.</p>}
  {typeof p.finite_slot_count==='string'&&<p>Calendário finito: {p.finite_slot_count} ocorrência(s) nominal(is) elegível(is).</p>}
  {Array.isArray(p.protected_preserved)&&<p>{p.protected_preserved.length} ocorrência(s) protegida(s) preservada(s), com identidade e condições aplicadas.</p>}
  {Array.isArray(p.affected_free_domains)&&<p>{p.affected_free_domains.length} segmento(s) livre(s) afetado(s).</p>}
  {Array.isArray(p.additions)&&<p>{p.additions.length} associação(ões) proposta(s) · {array(p.releases).length} liberação(ões).</p>}
  {Array.isArray(p.additions)&&p.additions.length>0&&<ul aria-label="Magnitudes das associações">{p.additions.map((v,i)=>{const a=v as Record<string,unknown>;return <li key={i}>Associação {i+1}: <Money minor={String(a.amount_minor)}/>{a.replaces_allocation_id?' · Substitui associação anterior explicitamente.':''}</li>;})}</ul>}
  <p className="callout">Esta operação não cria movimentações, pagamentos bancários ou crédito. Datas de vencimento não comprovam pagamento. Confira os efeitos antes de confirmar.</p>
 </section>;
}

/** One shared host preserves either M1 or Central requests across routes. */
export function RecurrenceOperationHost({rpc,space,signOut,children}:{rpc:Rpc;space:string;signOut:()=>void;children:ReactNode}){
 return <SessionDecisionHost signOut={signOut}><RecurrenceBridge rpc={rpc} space={space}>{children}</RecurrenceBridge></SessionDecisionHost>;
}
function RecurrenceBridge({rpc,space,children}:{rpc:Rpc;space:string;children:ReactNode}){
 const session=useSessionDecisions();
 function open(draft:Draft){session.open({...draft,closeLabel:'Fechar operação de recorrência',receiptButton:'Conferir recorrências',form:submit=>draft.form(intent=>submit({
  classify:failure,provesNoReceipt:provesNoOriginalReceipt,
  prepare:async signal=>{const p=await prepare(rpc,space,intent,signal);return {preview:<Preview prepared={p}/>,bind:uuid=>{const request=bindRequest(p,uuid);return{uuid,run:async signal=>{const r=await execute(rpc,space,request,signal);return{replayed:r.replayed,details:<><p className="receipt-id">Pedido: {r.request_id}</p><p>Comando {r.command} · série revisão {r.revisions.series}</p><p>Data: {r.created_at}</p><p className="receipt-id">Autor: {r.created_by}</p></>};}};}};},
 }))});}
 return <Context.Provider value={{open,revision:session.revision,pending:session.pending}}>{children}</Context.Provider>;
}
