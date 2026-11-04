import type {ReactNode} from 'react';
import type {Rpc} from '../ledger/contracts';
import {record} from '../ledger/contracts';
import {Money} from '../../components/ui';
import {civilLabel} from '../../lib/money';
import {useSessionDecisions} from '../operations/SessionDecisionHost';
import {actionLabels,centralFailure,executeCentral,prepareCentral,provesNoCentralReceipt,type CentralIntent,type CentralPrepared} from './client';
function CentralPreview({prepared}:{prepared:CentralPrepared}){
 const p=prepared.review.proposal,f=record(p.fields),source=prepared.review.dependencies.reminder_source?record(prepared.review.dependencies.reminder_source):null;
 return <section className="rec-review" aria-label="Prévia da decisão"><h3>Confira os efeitos</h3><h4>{actionLabels[prepared.intent.action]}</h4><p>Motivo: {String(prepared.intent.data.reason)}</p>
  <p>Consulta em {civilLabel(prepared.review.context.financial_day)} · {prepared.review.context.timezone}.</p>
  {f.terms!==undefined&&<p>Descrição: {String(record(f.terms).name)}</p>}{typeof f.due_on==='string'&&<p>Vencimento: {civilLabel(f.due_on)}</p>}
  {'due_after_minor' in p&&<p>Devido confirmado após decisão: {p.due_after_minor===null?'Desconhecido':<Money minor={String(p.due_after_minor)}/>}</p>}
  {'effective_after_minor' in p&&<p>Evidência efetiva considerada: <Money minor={String(p.effective_after_minor)}/></p>}
  {Array.isArray(p.additions)&&p.additions.length>0&&<ul>{p.additions.map((x,i)=><li key={i}>Associação {i+1}: <Money minor={String(record(x).amount_minor)}/></li>)}</ul>}
  {Array.isArray(p.releases)&&p.releases.length>0&&<p>{p.releases.length} associação(ões) liberada(s); fatos financeiros e história preservados.</p>}
  {typeof f.intent==='string'&&<p>Situação de acompanhamento: {f.intent==='waived'?'Dispensada':f.intent==='cancelled'?'Cancelada, sem afirmar perdão ou pagamento':'Ativa'}.</p>}
  {prepared.intent.action==='preferences'&&<p>Alertas internos de {String(f.source_kind)}: {f.enabled?'ativos':'silenciados'} · antecedência {String(f.lead_days)} dia(s) · atraso {f.overdue?'ativo':'silenciado'}.</p>}
  {source&&<p>Situação atual revisada: vencimento {civilLabel(String(source.due_on))}{source.needs_review?' · Necessita revisão':''}. Reconhecer ou adiar não altera vencimento ou obrigação.</p>}
  {p.close_refund===true&&<p>Encerramento solicitado com provas explícitas de estorno integral. Correções futuras podem exigir revisão.</p>}
  <p className="callout">Esta decisão não cria dinheiro, não executa pagamento e não altera o saldo. A prévia não reserva capacidade. Confirme somente após conferir os efeitos.</p>
 </section>;
}
export function useCentralOperations(rpc:Rpc,space:string){
 const session=useSessionDecisions();
 function open(draft:{title:string;form:(submit:(intent:CentralIntent)=>void)=>ReactNode;returnFocus?:HTMLElement}){session.open({...draft,closeLabel:'Fechar operação de conta',receiptButton:'Conferir contas',form:submit=>draft.form(intent=>submit({classify:centralFailure,provesNoReceipt:provesNoCentralReceipt,
  prepare:async signal=>{const p=await prepareCentral(rpc,space,intent,signal);return{preview:<CentralPreview prepared={p}/>,bind:uuid=>({uuid,run:async signal=>{const r=await executeCentral(rpc,space,p,uuid,signal);return{replayed:r.replayed,details:<><p className="receipt-id">Pedido: {r.request_id}</p><p>Decisão: {actionLabels[r.command]} · revisão {r.entity_revision}</p><p>Data: {r.created_at}</p><p className="receipt-id">Autor: {r.actor_id}</p></>};}})};},
 }))});}
 return{open,revision:session.revision,pending:session.pending};
}
