import type {ReactNode} from 'react';
import {Money} from '../../components/ui';
import {civilLabel} from '../../lib/money';
import {record,type Rpc} from '../ledger/contracts';
import {useSessionDecisions,type DecisionJob} from '../operations/SessionDecisionHost';
import {readPlanningReceipt,planningFailure,preparePlanning,provesNoPlanningReceipt,type PlanningIntent} from './client';
const labels:Record<string,string>={target_minor:'Alvo',amount_minor:'Reserva após decisão',budget_minor:'Teto do projeto',total_minor:'Custo total planejado',minimum_minor:'Mínimo da rodada',maximum_minor:'Máximo da rodada',entry_minor:'Entrada',margin_minor:'Margem mínima'};
export function PlanningBody({body}:{body:Record<string,unknown>}){const reference='origin' in body||'entry_id' in body;return <dl>{typeof body.name==='string'&&<><dt>Descrição</dt><dd>{body.name}</dd></>}{Object.entries(labels).filter(([key])=>body[key]!==undefined).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{body[key]===null?'Desconhecido ou não fixado':<Money minor={String(body[key])}/>}</dd></div>)}{typeof body.active==='boolean'&&<><dt>{reference?'Estado da referência':'Participação no planejamento'}</dt><dd>{reference?(body.active?'Referência ativa':'Referência liberada, história preservada'):(body.active?'Ativa por decisão explícita':'Cenário desligado da projeção principal')}</dd></>}</dl>;}
function FinancialReference({value}:{value:unknown}){const origin=record(value);return <p>{origin.kind==='bank'?'Referência bancária':'Compra de cartão'}: <span className="receipt-id">{String(origin.entry_id??origin.transaction_id)}</span></p>;}
function PlanningDecisionDetails({body,before}:{body:Record<string,unknown>;before:unknown}){
 const previous=before&&typeof before==='object'?record(before):null,priorConsumptions=Array.isArray(previous?.consumptions)?previous.consumptions.length:0;
 return <>
  {typeof body.paused==='boolean'&&<p>Sugestões da meta: {body.paused?'pausadas':'ativas'}.</p>}
  {typeof previous?.amount_minor==='string'&&typeof body.amount_minor==='string'&&<dl><dt>Reservado antes da decisão</dt><dd><Money minor={previous.amount_minor}/></dd><dt>Variação explícita da reserva</dt><dd><Money minor={(BigInt(body.amount_minor)-BigInt(previous.amount_minor)).toString()}/></dd></dl>}
  {Array.isArray(body.coverage)&&<section aria-label="Destinações da reserva"><h4>Destinações após a decisão</h4>{body.coverage.length?<ul>{body.coverage.map((v,i)=>{const c=record(v);return <li key={i}><span className="receipt-id">{String(c.identity)}</span> · <Money minor={String(c.amount_minor)}/></li>;})}</ul>:<p>Sem destinação a uma saída específica; nenhum consumo automático será inferido.</p>}</section>}
  {Array.isArray(body.consumptions)&&body.consumptions.slice(priorConsumptions).map((v,i)=>{const c=record(v);return <section key={i} aria-label="Prova nova de consumo"><h4>Nova prova de consumo</h4><FinancialReference value={c.origin}/><p>Valor consumido: <Money minor={String(c.amount_minor)}/>. Não é um novo lançamento.</p></section>;})}
  {body.origin!==undefined&&<FinancialReference value={body.origin}/>}
  {typeof body.entry_id==='string'&&<FinancialReference value={{kind:'bank',entry_id:body.entry_id}}/>}
  {typeof body.purchase_id==='string'&&<p>Intenção de origem da conversão: <span className="receipt-id">{body.purchase_id}</span>. Esta referência não pode ser reutilizada em outra meta.</p>}
  {body.target!==undefined&&body.target!==null&&<p>Obrigação representada, sem duplicar previsão: <span className="receipt-id">{JSON.stringify(body.target)}</span>.</p>}
  {typeof body.medium==='string'&&<p>Meio da hipótese: {body.medium==='card'?'cartão, com agenda explícita assumida':'saídas bancárias nas datas informadas'}{typeof body.card_id==='string'&&<> · referência do cartão: <span className="receipt-id">{body.card_id}</span></>}.</p>}
  {typeof body.entry_on==='string'&&<p>Data-base da intenção/entrada: {civilLabel(body.entry_on)}.</p>}
  {typeof body.starts_on==='string'&&typeof body.ends_on==='string'&&<p>Período do projeto: {civilLabel(body.starts_on)} a {civilLabel(body.ends_on)}.</p>}
 </>;
}
export function usePlanningOperations(rpc:Rpc,space:string){
 const session=useSessionDecisions();
 function open(draft:{title:string;form:(submit:(i:PlanningIntent)=>void)=>ReactNode;returnFocus?:HTMLElement}){session.open({...draft,closeLabel:'Fechar decisão de planejamento',receiptButton:'Conferir planejamento',form:submit=>draft.form(intent=>submit({classify:planningFailure,provesNoReceipt:provesNoPlanningReceipt,
  prepare:async signal=>{const p=await preparePlanning(rpc,space,intent,signal),body=record(p.review.body),names=p.review.names?record(p.review.names):{};return{preview:<section aria-label="Prévia de planejamento"><h3>Confira a destinação e os efeitos</h3><PlanningBody body={body}/><PlanningDecisionDetails body={body} before={p.review.before}/>{Object.entries(names).filter(([,v])=>v!==null).map(([k,v])=><p key={k}>{({account:'Conta-fonte',goal:'Meta',project:'Projeto',accounts:'Contas líquidas'} as Record<string,string>)[k]??'Referência'}: {Array.isArray(v)?v.join(', '):String(v)}</p>)}{body.weight!==undefined&&<p>Peso relativo: {String(body.weight)}. Prazo não altera o peso automaticamente.</p>}{body.deadline!==undefined&&<p>Prazo: {body.deadline===null?'sem prazo fixado':civilLabel(String(body.deadline))}.</p>}{body.horizon_days!==undefined&&<p>Horizonte: {String(body.horizon_days)} dias, limitado a12meses civis.</p>}{Array.isArray(body.due_dates)&&<><p>Agenda hipotética de caixa, sem deduzir o custo integral outra vez:</p><ol>{body.due_dates.map((d,i)=><li key={i}>{civilLabel(String(d))}</li>)}</ol></>}<p>Motivo: {p.intent.reason}</p>{p.intent.kind==='reserve'&&<p>A cobertura conservadora será novamente conferida. Reserva virtual não executa transferência.</p>}<p>Nenhum lançamento, compra ou pagamento será criado. Simulação não baixa a reserva persistida.</p></section>,bind:uuid=>({uuid,run:async signal=>{
   const r=readPlanningReceipt(await rpc('mutate_personal_planning',{p_request_id:uuid,p_action:p.intent.action,p_resource_id:p.intent.id,p_kind:p.intent.kind,p_body:p.intent.body,p_expected:p.expected,p_reason:p.intent.reason,p_review:p.review},signal),space,p,uuid);
   return{replayed:r.replayed,details:<><p>Decisão de planejamento confirmada, sem movimentação automática.</p><p className="receipt-id">Pedido: {uuid}</p><p>Data: {String(r.at)}</p></>};
  }})};},
 }))});}
 function openJob(title:string,job:DecisionJob){session.open({title,closeLabel:'Fechar distribuição',receiptButton:'Conferir metas',form:submit=><><p>Destinar a sugestão inteira como reservas virtuais na conta escolhida, sem transferência.</p><button className="button primary" onClick={()=>submit(job)}>Consultar prévia da distribuição</button></>});}
 return{open,openJob,revision:session.revision,pending:session.pending};
}
