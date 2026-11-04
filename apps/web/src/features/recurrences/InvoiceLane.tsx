import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { readCards,type CardsView } from '../cards/contracts';
import type { Rpc } from '../ledger/contracts';
import {ReminderCard} from '../central/Reminders';
export function InvoiceLane({rpc,snapshot,revision}:{rpc:Rpc;snapshot:AccountSnapshot;revision:number}){
 const [attempt,setAttempt]=useState(0),[loaded,setLoaded]=useState<{key:string;data?:CardsView;error?:boolean}>({key:''}),key=`${snapshot.space_id}:${revision}:${attempt}`;
 useEffect(()=>{const c=new AbortController();let active=true;void rpc('get_personal_cards',{p_card_id:null,p_before:null},c.signal).then(v=>{const data=readCards(v,snapshot.space_id);if(active)setLoaded({key,data});}).catch(()=>{if(active)setLoaded({key,error:true});});return()=>{active=false;c.abort();};},[rpc,snapshot.space_id,key]);
 const data=loaded.key===key?loaded.data:undefined;
 return <section className="panel personal-panel rec-invoices"><h2>Faturas de cartão · pagamentos a acompanhar</h2><p>Faturas representam passivo e saída de caixa. As ocorrências de cartão acima acompanham consumo; não somamos as duas fontes como se fossem duas dívidas.</p>
  {loaded.key!==key&&<p role="status">Consultando as faturas atuais…</p>}{loaded.key===key&&loaded.error&&<p role="alert">Faturas indisponíveis; o total não pode ser presumido zero. <button className="text-button" onClick={()=>setAttempt(x=>x+1)}>Atualizar faturas</button></p>}
  {data&&<><p>Posição atual em {civilLabel(data.as_of)} · inclui vencidas e próximas até {civilLabel(data.horizon)}. Não é um total consolidado com previsões de recorrências.</p><ul className="card-invoices">{data.cards.flatMap(c=>c.invoices.filter(i=>i.due_on<=data.horizon&&(BigInt(i.remaining_minor)>0n||i.due_on>=data.today)).map(i=><li key={`${c.id}:${i.id}`}><div><h3>{c.settings.name} · {civilLabel(i.due_on)}</h3><p>{BigInt(i.remaining_minor)===0n?'Sem saldo a pagar nesta fatura':i.due_on<data.today?'Em atraso':i.due_on===data.today?'Vencendo hoje':'Próximo vencimento'}</p><p>Restante S2: <Money minor={i.remaining_minor}/></p><p>Crédito aplicado ou saldo zero não comprovam pagamento bancário de cada compra.</p><ReminderCard rpc={rpc} space={snapshot.space_id} target={{kind:'invoice',card_id:c.id,id:i.id}}/></div><Link className="button secondary" to="/app/cartoes">Abrir cartões e conferir fatura</Link></li>))}</ul>{data.cards.every(c=>!c.invoices.some(i=>i.due_on<=data.horizon&&BigInt(i.remaining_minor)>0n))&&<p>Nenhuma fatura com restante positivo no horizonte consultado.</p>}</>}
  <details><summary>Contas avulsas e notificações futuras</summary><p>Contas únicas estão na área Contas avulsas e na Central. Não usamos recorrências artificiais para representá-las. Lembretes atuais são internos, sem e-mail, WhatsApp, push ou agendamento externo.</p></details>
 </section>;
}
