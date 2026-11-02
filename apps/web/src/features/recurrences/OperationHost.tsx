import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { Rpc } from '../ledger/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { recurrenceNominalOn,type Schedule } from '@financeiro/domain';
import { array, commandLabels, readTerms, type Receipt } from './contracts';
import { bindRequest, execute, failure, prepare, provesNoOriginalReceipt, type Intent, type Prepared, type Request } from './client';

interface Draft { title:string;form:(submit:(intent:Intent)=>void)=>ReactNode;returnFocus?:HTMLElement }
function DraftFields({draft,submit,busy}:{draft:Draft;submit:(intent:Intent)=>void;busy:boolean}){return <fieldset disabled={busy}>{draft.form(submit)}</fieldset>;}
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

/** One session-bound host survives route changes; no financial browser storage. */
export function RecurrenceOperationHost({rpc,space,signOut,children}:{rpc:Rpc;space:string;signOut:()=>void;children:ReactNode}){
 const [draft,setDraft]=useState<Draft|null>(null),[prepared,setPrepared]=useState<Prepared|null>(null),[request,setRequest]=useState<Request|null>(null);
 const [receipt,setReceipt]=useState<Receipt|null>(null),[busy,setBusy]=useState(false),[problem,setProblem]=useState<ReturnType<typeof failure>|null>(null);
 const [visible,setVisible]=useState(false),[revision,setRevision]=useState(0),[dismiss,setDismiss]=useState(false);
 const pending=useRef(false),controller=useRef<AbortController|null>(null),heading=useRef<HTMLHeadingElement>(null),opener=useRef<HTMLElement|null>(null),lastIntent=useRef<Intent|null>(null);
 const unresolved=useRef(false);
 useEffect(()=>{const c=new AbortController();controller.current=c;return()=>{c.abort();controller.current=null;};},[]);
 useEffect(()=>{if(!receipt)return;const t=setTimeout(()=>setDismiss(true),500);return()=>clearTimeout(t);},[receipt]);
 useLayoutEffect(()=>{if(visible)heading.current?.focus();},[visible,prepared,receipt]);
 const uncertain=!!request&&!receipt&&problem?.kind==='uncertain';
 function close(){if(busy||(receipt&&!dismiss))return;if(uncertain){setVisible(false);return;}unresolved.current=false;setVisible(false);setDraft(null);setPrepared(null);setRequest(null);setReceipt(null);setDismiss(false);setProblem(null);lastIntent.current=null;}
 async function review(intent:Intent){const signal=controller.current?.signal;if(!signal||pending.current)return;lastIntent.current=intent;pending.current=true;setBusy(true);setProblem(null);setPrepared(null);
  try{const p=await prepare(rpc,space,intent,signal);if(!signal.aborted){setPrepared(p);setRequest(null);}}
  catch(e){if(!signal.aborted){const f=failure(e);setProblem({kind:'review',message:f.kind==='uncertain'?'Não foi possível consultar a prévia. Esta consulta não enviou uma nova escrita. Confira a conexão e consulte novamente.':f.message});}}
  finally{pending.current=false;if(!signal.aborted)setBusy(false);}
 }
 async function confirm(){const signal=controller.current?.signal;if(!signal||pending.current||!prepared)return;
  const original=request??bindRequest(prepared);setRequest(original);pending.current=true;setBusy(true);setProblem(null);
  try{const r=await execute(rpc,space,original,signal);if(!signal.aborted){unresolved.current=false;setReceipt(r);setRevision(v=>v+1);}}
  catch(e){if(!signal.aborted){const f=failure(e);if(provesNoOriginalReceipt(e))unresolved.current=false;else if(f.kind==='uncertain')unresolved.current=true;
   setProblem(unresolved.current&&f.kind!=='uncertain'?{kind:'uncertain',message:'Esta tentativa não confirmou o resultado do pedido anterior. Ele continua desconhecido. Preserve o pedido original e use a recuperação; não criaremos outro identificador.'}:f);}}
  finally{pending.current=false;if(!signal.aborted)setBusy(false);}
 }
 function open(next:Draft){if(draft){setVisible(true);return;}opener.current=next.returnFocus??(document.activeElement instanceof HTMLElement?document.activeElement:null);setDraft(next);setVisible(true);}
 return <Context.Provider value={{open,revision,pending:!!request&&!receipt}}>{children}
  {draft&&!visible&&<aside className="rec-recovery panel" role="status"><p>{uncertain?'Há um pedido de recorrência com resultado ainda não confirmado.':'Há uma operação de recorrência aberta.'}</p><button className="button primary" onClick={()=>setVisible(true)}>Retomar pedido original</button></aside>}
  {draft&&visible&&<Dialog.Root open onOpenChange={o=>{if(!o)close();}}><Dialog.Portal><Dialog.Overlay className="dialog-overlay"/>
   <Dialog.Content className="dialog-content composer account-composer rec-composer" onOpenAutoFocus={e=>{e.preventDefault();heading.current?.focus();}} onCloseAutoFocus={e=>{e.preventDefault();(opener.current?.isConnected?opener.current:document.getElementById('page-title'))?.focus();}} onPointerDownOutside={e=>e.preventDefault()} onEscapeKeyDown={e=>{if(busy)e.preventDefault();}}>
    <div className="composer-header"><Dialog.Title asChild><h2 tabIndex={-1} ref={heading}>{receipt?'Decisão confirmada.':prepared?'Confira a prévia.':draft.title}</h2></Dialog.Title><Dialog.Description>Planejamento e acompanhamento. Nenhuma movimentação automática.</Dialog.Description><button className="icon-button account-close" aria-label={uncertain?'Minimizar pedido pendente':'Fechar operação de recorrência'} disabled={busy} onClick={close}><X aria-hidden="true"/></button></div>
    {problem&&<p role="alert" className="form-error">{problem.message}</p>}
    {busy&&<p role="status">{request?'Enviando e aguardando confirmação do Financeiro…':'Consultando prévia atual…'}</p>}
    {receipt?<><p role="status">Decisão confirmada pelo Financeiro. As consultas atuais serão recarregadas separadamente; não é necessário gravar outra vez.</p><p>{receipt.replayed?'Pedido recuperado por replay.':'Decisão registrada uma única vez.'}</p><details><summary>Recibo e trilha</summary><p className="receipt-id">Pedido: {receipt.request_id}</p><p>Comando {receipt.command} · série revisão {receipt.revisions.series}</p><p>Data: {receipt.created_at}</p><p className="receipt-id">Autor: {receipt.created_by}</p></details><button className="button primary" disabled={!dismiss} onClick={close}>Conferir recorrências</button></>
     :prepared?<><Preview prepared={prepared}/>{!problem&&<button className="button primary" disabled={busy} onClick={()=>void confirm()}>Confirmar decisão</button>}
       {uncertain&&<><p className="receipt-id">Pedido preservado nesta sessão: {request?.uuid}</p><button className="button primary" disabled={busy} onClick={()=>void confirm()}>Recuperar pedido original</button><button className="button secondary" disabled={busy} onClick={()=>setVisible(false)}>Minimizar e consultar registros</button></>}
       {(!request||problem?.kind==='review'||problem?.kind==='rejected')&&<><button className="button secondary" disabled={busy} onClick={()=>{setPrepared(null);setRequest(null);setProblem(null);}}>Voltar aos campos</button>{problem&&<button className="button primary" disabled={busy} onClick={()=>lastIntent.current&&void review(lastIntent.current)}>Atualizar prévia e revisar</button>}</>}
      </>:<DraftFields draft={draft} busy={busy} submit={review}/>}
    <p className="onboarding-note">O pedido fica somente na memória desta sessão. Recarregar ou sair pode perder essa recuperação; não significa cancelar uma gravação já enviada.</p><button className="text-button account-signout" onClick={signOut}>Sair desta sessão</button>
   </Dialog.Content></Dialog.Portal></Dialog.Root>}
 </Context.Provider>;
}
