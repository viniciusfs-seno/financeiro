import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {X} from 'lucide-react';
import {useOperationProtection} from '../../pwa/protection';
export interface DecisionFailure {kind:'review'|'rejected'|'uncertain';message:string;}
export interface ConfirmedDecision {replayed:boolean;details:ReactNode;}
export interface BoundDecision {uuid:string;run:(signal:AbortSignal)=>Promise<ConfirmedDecision>;}
export interface DecisionReview {preview:ReactNode;bind:(uuid:string)=>BoundDecision;}
export interface DecisionJob {
 prepare:(signal:AbortSignal)=>Promise<DecisionReview>;
 classify:(error:unknown)=>DecisionFailure;
 provesNoReceipt:(error:unknown)=>boolean;
}
export interface DecisionDraft {
 title:string;form:(submit:(job:DecisionJob)=>void)=>ReactNode;returnFocus?:HTMLElement;
 closeLabel:string;receiptButton:string;
}
interface Decisions {open:(draft:DecisionDraft)=>void;revision:number;pending:boolean;}
const Context=createContext<Decisions|null>(null);
export function useSessionDecisions(){const value=useContext(Context);if(!value)throw Error('Host de decisões indisponível');return value;}
function DraftFields({draft,submit,busy}:{draft:DecisionDraft;submit:(job:DecisionJob)=>void;busy:boolean}){return <fieldset disabled={busy}>{draft.form(submit)}</fieldset>;}
/** Shared UI state machine. Domain adapters authenticate/validate receipts; no browser persistence. */
export function SessionDecisionHost({signOut,children}:{signOut:()=>void;children:ReactNode}){
 const [draft,setDraft]=useState<DecisionDraft|null>(null),[prepared,setPrepared]=useState<DecisionReview|null>(null),[request,setRequest]=useState<BoundDecision|null>(null);
 const [receipt,setReceipt]=useState<ConfirmedDecision|null>(null),[busy,setBusy]=useState(false),[problem,setProblem]=useState<DecisionFailure|null>(null);
 const [visible,setVisible]=useState(false),[revision,setRevision]=useState(0),[dismiss,setDismiss]=useState(false);
 const pending=useRef(false),controller=useRef<AbortController|null>(null),heading=useRef<HTMLHeadingElement>(null),opener=useRef<HTMLElement|null>(null),lastJob=useRef<DecisionJob|null>(null),unresolved=useRef(false);
 useEffect(()=>{const c=new AbortController();controller.current=c;return()=>{c.abort();controller.current=null;};},[]);
 useEffect(()=>{if(!receipt)return;const t=setTimeout(()=>setDismiss(true),500);return()=>clearTimeout(t);},[receipt]);
 useLayoutEffect(()=>{if(visible)heading.current?.focus();},[visible,prepared,receipt]);
 const uncertain=!!request&&!receipt&&problem?.kind==='uncertain';
 useOperationProtection(busy || (!!request && !receipt));
 function close(){if(busy||(receipt&&!dismiss))return;if(uncertain){setVisible(false);return;}unresolved.current=false;setVisible(false);setDraft(null);setPrepared(null);setRequest(null);setReceipt(null);setDismiss(false);setProblem(null);lastJob.current=null;}
 async function review(job:DecisionJob){const signal=controller.current?.signal;if(!signal||pending.current)return;lastJob.current=job;pending.current=true;setBusy(true);setProblem(null);setPrepared(null);
  try{const p=await job.prepare(signal);if(!signal.aborted){setPrepared(p);setRequest(null);}}
  catch(e){if(!signal.aborted){const f=job.classify(e);setProblem({kind:'review',message:f.kind==='uncertain'?'Não foi possível consultar a prévia. Esta consulta não enviou uma nova escrita. Confira a conexão e consulte novamente.':f.message});}}
  finally{pending.current=false;if(!signal.aborted)setBusy(false);}
 }
 async function confirm(){const signal=controller.current?.signal,job=lastJob.current;if(!signal||!job||pending.current||!prepared)return;
  const original=request??prepared.bind(crypto.randomUUID());setRequest(original);pending.current=true;setBusy(true);setProblem(null);
  try{const r=await original.run(signal);if(!signal.aborted){unresolved.current=false;setReceipt(r);setRevision(v=>v+1);}}
  catch(e){if(!signal.aborted){const f=job.classify(e);if(job.provesNoReceipt(e))unresolved.current=false;else if(f.kind==='uncertain')unresolved.current=true;
   setProblem(unresolved.current&&f.kind!=='uncertain'?{kind:'uncertain',message:'Esta tentativa não confirmou o resultado do pedido anterior. Ele continua desconhecido. Preserve o pedido original e use a recuperação; não criaremos outro identificador.'}:f);}}
  finally{pending.current=false;if(!signal.aborted)setBusy(false);}
 }
 function open(next:DecisionDraft){if(draft){setVisible(true);return;}opener.current=next.returnFocus??(document.activeElement instanceof HTMLElement?document.activeElement:null);setDraft(next);setVisible(true);}
 return <Context.Provider value={{open,revision,pending:!!request&&!receipt}}>{children}
  {draft&&!visible&&<aside className="rec-recovery panel" role="status"><p>{uncertain?'Há um pedido com resultado ainda não confirmado.':'Há uma operação aberta.'}</p><button className="button primary" onClick={()=>setVisible(true)}>Retomar pedido original</button></aside>}
  {draft&&visible&&<Dialog.Root open onOpenChange={o=>{if(!o)close();}}><Dialog.Portal><Dialog.Overlay className="dialog-overlay"/>
   <Dialog.Content className="dialog-content composer account-composer rec-composer" onOpenAutoFocus={e=>{e.preventDefault();heading.current?.focus();}} onCloseAutoFocus={e=>{e.preventDefault();(opener.current?.isConnected?opener.current:document.getElementById('page-title'))?.focus();}} onPointerDownOutside={e=>e.preventDefault()} onEscapeKeyDown={e=>{if(busy)e.preventDefault();}}>
    <div className="composer-header"><Dialog.Title asChild><h2 tabIndex={-1} ref={heading}>{receipt?'Decisão confirmada.':prepared?'Confira a prévia.':draft.title}</h2></Dialog.Title><Dialog.Description>Planejamento e acompanhamento. Nenhuma movimentação automática.</Dialog.Description><button className="icon-button account-close" aria-label={uncertain?'Minimizar pedido pendente':draft.closeLabel} disabled={busy} onClick={close}><X aria-hidden="true"/></button></div>
    {problem&&<p role="alert" className="form-error">{problem.message}</p>}{busy&&<p role="status">{request?'Enviando e aguardando confirmação do Financeiro…':'Consultando prévia atual…'}</p>}
    {receipt?<><p role="status">Decisão confirmada pelo Financeiro. As consultas atuais serão recarregadas separadamente; não é necessário gravar outra vez.</p><p>{receipt.replayed?'Pedido recuperado por replay.':'Decisão registrada uma única vez.'}</p><details><summary>Recibo e trilha</summary>{receipt.details}</details><button className="button primary" disabled={!dismiss} onClick={close}>{draft.receiptButton}</button></>
     :prepared?<>{prepared.preview}{!problem&&<button className="button primary" disabled={busy} onClick={()=>void confirm()}>Confirmar decisão</button>}
       {uncertain&&<><p className="receipt-id">Pedido preservado nesta sessão: {request?.uuid}</p><button className="button primary" disabled={busy} onClick={()=>void confirm()}>Recuperar pedido original</button><button className="button secondary" disabled={busy} onClick={()=>setVisible(false)}>Minimizar e consultar registros</button></>}
       {(!request||problem?.kind==='review'||problem?.kind==='rejected')&&<><button className="button secondary" disabled={busy} onClick={()=>{setPrepared(null);setRequest(null);setProblem(null);}}>Voltar aos campos</button>{problem&&<button className="button primary" disabled={busy} onClick={()=>lastJob.current&&void review(lastJob.current)}>Atualizar prévia e revisar</button>}</>}
      </>:<DraftFields draft={draft} busy={busy} submit={review}/>}
    <p className="onboarding-note">O pedido fica somente na memória desta sessão. Recarregar ou sair pode perder essa recuperação; não significa cancelar uma gravação já enviada.</p><button className="text-button account-signout" onClick={signOut}>Sair desta sessão</button>
   </Dialog.Content></Dialog.Portal></Dialog.Root>}
 </Context.Provider>;
}
