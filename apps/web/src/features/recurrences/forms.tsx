import { useEffect, useState, type FormEvent } from 'react';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { readCategories, type Category, type Params, type Rpc } from '../ledger/contracts';
import { usePage } from '../ledger/usePage';
import { readCards, type Card } from '../cards/contracts';
import { natural, readCalendar, type CalendarItem, type Command, type Occurrence, type Series, type Terms } from './contracts';
import type { Intent } from './client';
import type { OriginReader } from './origins';
import { EvidencePicker, type Selection } from './EvidencePicker';
import { amount, reason, date, brl, AmountInput } from './fields';

export function useOptions(rpc:Rpc,space:string){
 const categories=usePage(rpc,'list_personal_categories',{p_include_archived:true,p_limit:100},space,readCategories);
 const [loaded,setLoaded]=useState<{cards:Card[];error:boolean;ready:boolean}>({cards:[],error:false,ready:false}),[attempt,setAttempt]=useState(0);
 useEffect(()=>{const c=new AbortController();let active=true;void rpc('get_personal_cards',{p_card_id:null,p_before:null},c.signal).then(v=>{const cards=readCards(v,space).cards;if(active)setLoaded({cards,error:false,ready:true});}).catch(()=>{if(active)setLoaded({cards:[],error:true,ready:true});});return()=>{active=false;c.abort();};},[rpc,space,attempt]);
 return{categories,cards:loaded.cards,loading:!loaded.ready,error:loaded.error,reload:()=>setAttempt(a=>a+1)};
}
export function TermsFields({value,change,snapshot,categories,cards,fixedDirection=false,fixedNature=false}:{value:Terms;change:(t:Terms)=>void;snapshot:AccountSnapshot;categories:Category[];cards:Card[];fixedDirection?:boolean;fixedNature?:boolean}){
 return <fieldset className="rec-fields"><legend>Condições</legend><label>Nome<input maxLength={100} value={value.name} onChange={e=>change({...value,name:e.target.value})} autoComplete="off"/></label>
  <label>Direção<select disabled={fixedDirection} value={value.direction} onChange={e=>change({...value,direction:e.target.value as Terms['direction'],category_id:null,payment:{medium:'bank',account_id:null,card_id:null}})}><option value="expense">Despesa</option><option value="income">Receita</option></select></label>
  <label>Natureza<select disabled={fixedNature} value={value.nature} onChange={e=>change({...value,nature:e.target.value as Terms['nature']})}><option value="recurring_bill">Conta recorrente</option><option value="subscription">Assinatura</option></select></label>
  <label>Meio esperado<select value={value.payment.medium} onChange={e=>change({...value,payment:{medium:e.target.value as 'bank'|'card',account_id:null,card_id:null}})}><option value="bank">Conta bancária/manual</option>{value.direction==='expense'&&<option value="card">Compra no cartão</option>}</select></label>
  <label>{value.payment.medium==='bank'?'Conta esperada':'Cartão esperado'}<select value={value.payment.account_id??value.payment.card_id??''} onChange={e=>change({...value,payment:{...value.payment,account_id:value.payment.medium==='bank'?e.target.value||null:null,card_id:value.payment.medium==='card'?e.target.value||null:null}})}><option value="">Não fixar recurso esperado</option>{value.payment.medium==='bank'?snapshot.accounts.map(a=><option key={a.id} value={a.id} disabled={!!a.archived_at}>{a.name}{a.archived_at?' · Arquivada':''}</option>):cards.map(c=><option key={c.id} value={c.id} disabled={c.settings.archived}>{c.settings.name}{c.settings.archived?' · Arquivado':''}</option>)}</select></label>
  <label>Categoria<select value={value.category_id??''} onChange={e=>change({...value,category_id:e.target.value||null})}><option value="">Sem categoria esperada</option>{categories.filter(c=>c.kind===value.direction).map(c=><option key={c.id} value={c.id} disabled={!!c.archived_at}>{c.name}{c.archived_at?' · Arquivada':''}</option>)}</select></label>
  <label>Qualificação do valor previsto<select value={value.forecast.mode} onChange={e=>change({...value,forecast:{mode:e.target.value as Terms['forecast']['mode'],amount_minor:null}})}><option value="unknown">Desconhecido</option><option value="fixed">Fixo</option><option value="estimated">Estimado</option></select></label>
  {fixedDirection&&<p>A direção da série é preservada. Outra direção exige outra série.</p>}{fixedNature&&<p>A natureza é preservada nesta operação; revisão prospectiva de natureza usa Revisar série.</p>}
 </fieldset>;
}
interface FormProps {rpc:Rpc;snapshot:AccountSnapshot;submit:(intent:Intent)=>void}
function useSubmit(submit:(intent:Intent)=>void,build:()=>Intent){const [error,setError]=useState('');return{error,onSubmit:(event:FormEvent)=>{event.preventDefault();try{submit(build());setError('');}catch(e){setError(e instanceof Error?e.message:'Revise os campos.');}}};}
function OptionsStatus({options}:{options:ReturnType<typeof useOptions>}){return <>{(options.error||options.categories.error)&&<p role="alert">Algumas opções não puderam ser consultadas. <button type="button" className="text-button" onClick={()=>{options.reload();options.categories.reload();}}>Atualizar opções</button></p>}{options.categories.next_cursor&&<button type="button" className="text-button" disabled={options.categories.loading} onClick={options.categories.more}>Carregar mais categorias</button>}</>;}
export function SlotPicker({rpc,series,onSelect}:{rpc:Rpc;series:Series;onSelect:(item:CalendarItem)=>void}){
 const [loaded,setLoaded]=useState<{items:CalendarItem[];cursor:Params|null;error:boolean}>({items:[],cursor:null,error:false}),[cursor,setCursor]=useState<Params|null>(null);
 useEffect(()=>{const c=new AbortController();let active=true;void rpc('get_personal_recurrence_calendar',{p_range:null,p_cutoff:null,p_filters:{series_ids:[series.id]},p_cursor:cursor,p_page_size:100},c.signal).then(v=>{const p=readCalendar(v);if(active)setLoaded(old=>({items:cursor?[...old.items,...p.items]:p.items,cursor:p.next_cursor,error:false}));}).catch(()=>{if(active)setLoaded(old=>({...old,error:true}));});return()=>{active=false;c.abort();};},[rpc,series.id,cursor]);
 return <fieldset className="rec-fields"><legend>Primeira ocorrência da mudança</legend><label>Escolher uma data nominal<select defaultValue="" onChange={e=>{const selected=loaded.items.find(i=>`${i.key.segment_id}:${i.key.ordinal}`===e.target.value);if(selected)onSelect(selected);}}><option value="">Selecione uma ocorrência nos próximos 90 dias</option>{loaded.items.map(i=><option key={`${i.key.segment_id}:${i.key.ordinal}`} value={`${i.key.segment_id}:${i.key.ordinal}`}>{civilLabel(i.nominal_on)} · {i.intent==='paused'?'Pausada':'Programada'} · {i.conditions.name}</option>)}</select></label>{loaded.error&&<p role="alert">Calendário não consultado. A ausência de opções não significa ausência de cobranças.</p>}{loaded.cursor&&<button type="button" className="text-button" onClick={()=>setCursor(loaded.cursor)}>Carregar mais ocorrências</button>}<p>Ocorrências protegidas preservam suas condições. Confira os segmentos e a vigência na prévia.</p></fieldset>;
}
export function SeriesForm({rpc,snapshot,submit,command,series}:{command:'C01'|'C02'|'C03'|'C04';series?:Series}&FormProps){
 const options=useOptions(rpc,snapshot.space_id),initial=series?.versions.at(-1)?.conditions;
 const initialSegment=series?.segments.reduce((latest,s)=>s.nominal_start>latest.nominal_start?s:latest);
 const [terms,setTerms]=useState<Terms>(initial??{name:'',direction:'expense',nature:'recurring_bill',payment:{medium:'bank',account_id:null,card_id:null},category_id:null,forecast:{mode:'unknown',amount_minor:null}});
 const [forecast,setForecast]=useState(brl(initial?.forecast.amount_minor??null)),[frequency,setFrequency]=useState<string>(initialSegment?.frequency??'monthly'),[anchor,setAnchor]=useState(initialSegment?.anchor_on??snapshot.as_of),[start,setStart]=useState(snapshot.as_of),[end,setEnd]=useState(initialSegment?.nominal_end??'');
 const [segment,setSegment]=useState(initialSegment?.id??''),[ordinal,setOrdinal]=useState(''),[until,setUntil]=useState(''),[cutoff,setCutoff]=useState(snapshot.as_of),[action,setAction]=useState('pause'),[why,setWhy]=useState('');
 const form=useSubmit(submit,()=>{
  const full={...terms,name:reason(terms.name),forecast:{mode:terms.forecast.mode,amount_minor:terms.forecast.mode==='unknown'?null:amount(forecast,true)}};
  if([...full.name].length>100)throw Error('Use um nome de até 100 caracteres.');
  const schedule={frequency,anchor_on:date(anchor),starts_on:date(start),ends_before:end?date(end):null};
  const common={p_series_id:series?.id,p_segment_id:segment,p_reason:command==='C01'?'':reason(why)};
  if(command==='C01')return{command,title:'Criar recorrência',args:{p_terms:full,p_schedule:schedule}};
  if(!series||!segment)throw Error('Escolha um segmento existente.');
  if(command==='C02')return{command,title:'Revisar série',args:{...common,p_from_ordinal:natural(ordinal),p_terms:full}};
  if(command==='C03')return{command,title:'Substituir calendário',args:{...common,p_cutoff_on:date(cutoff),p_terms:full,p_schedule:schedule}};
  return{command,title:'Alterar ciclo da série',args:{...common,p_action:action,p_from_ordinal:natural(ordinal),p_until_ordinal:action==='cancel'?null:natural(until)}};
 });
 return <form className="access-form rec-form" onSubmit={form.onSubmit} noValidate>
  {series&&<SlotPicker rpc={rpc} series={series} onSelect={i=>{setSegment(i.key.segment_id);setOrdinal(i.key.ordinal);setUntil((BigInt(i.key.ordinal)+1n).toString());setCutoff(i.nominal_on);if(command==='C03'){const s=series.segments.find(s=>s.id===i.key.segment_id);setStart(i.nominal_on);setAnchor(s?.anchor_on??i.nominal_on);setFrequency(s?.frequency??'monthly');setEnd(s?.nominal_end??'');}setTerms(i.conditions);setForecast(brl(i.conditions.forecast.amount_minor));}}/>}
  {command!=='C04'&&<><TermsFields value={terms} change={setTerms} snapshot={snapshot} categories={options.categories.items} cards={options.cards} fixedDirection={!!series} fixedNature={command==='C03'}/>{terms.forecast.mode!=='unknown'&&<AmountInput label="Valor previsto (R$)" value={forecast} onChange={setForecast}/>}<OptionsStatus options={options}/></>}
  {(command==='C01'||command==='C03')&&<fieldset className="rec-fields"><legend>Calendário civil</legend><label>Frequência<select value={frequency} onChange={e=>setFrequency(e.target.value)}><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select></label><label>Âncora do calendário<input type="date" value={anchor} onChange={e=>setAnchor(e.target.value)}/></label><label>Data inicial<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>Data final exclusiva (opcional)<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label><p>A âncora mantém o dia preferido; meses curtos não deslocam os meses seguintes. O início impede ocorrências anteriores.</p>{command==='C03'&&<label>Data de corte da substituição<input type="date" value={cutoff} onChange={e=>setCutoff(e.target.value)}/></label>}</fieldset>}
  {command==='C04'&&<><label>Ação na série<select value={action} onChange={e=>setAction(e.target.value)}><option value="pause">Pausar período</option><option value="resume">Retomar período explicitamente</option><option value="cancel">Cancelar caudas futuras livres</option></select></label>{action!=='cancel'&&<label>Limite exclusivo do período (ordinal)<input inputMode="numeric" value={until} onChange={e=>setUntil(e.target.value)}/><small>Slots anteriores a esse limite são afetados. Retomada não recupera automaticamente cobranças passadas.</small></label>}</>}
  {series&&<details><summary>Segmento e início avançado</summary><label>Segmento de calendário<select value={segment} onChange={e=>setSegment(e.target.value)}>{series.segments.map(s=><option key={s.id} value={s.id}>Desde {civilLabel(s.nominal_start)} · {s.frequency}</option>)}</select></label>{command!=='C03'&&<label>Ordinal inicial (0 é o primeiro slot)<input inputMode="numeric" value={ordinal} onChange={e=>setOrdinal(e.target.value)}/></label>}</details>}
  {command!=='C01'&&<label>Motivo da decisão<textarea maxLength={300} value={why} onChange={e=>setWhy(e.target.value)}/></label>}
  {form.error&&<p role="alert" className="form-error">{form.error}</p>}<button className="button primary">Consultar prévia</button>
 </form>;
}

export function OccurrenceForm({rpc,snapshot,submit,command,occurrence,readOrigins}:{command:Command;occurrence:Occurrence;readOrigins?:OriginReader}&FormProps){
 const o=occurrence,options=useOptions(rpc,snapshot.space_id),[why,setWhy]=useState(''),[due,setDue]=useState(''),[unknown,setUnknown]=useState(true),[confirmed,setConfirmed]=useState(false),[adjusted,setAdjusted]=useState(o.adjusted_on);
 const [terms,setTerms]=useState(o.conditions),[forecast,setForecast]=useState(brl(o.conditions.forecast.amount_minor));
 const [selected,setSelected]=useState<string[]>([]),[additions,setAdditions]=useState<Selection[]>([]),[previous,setPrevious]=useState(''),[proofs,setProofs]=useState<string[]>([]),[acceptExcess,setAcceptExcess]=useState(false),[overrideResource,setOverrideResource]=useState(false),[intent,setIntent]=useState('');
 const form=useSubmit(submit,()=>{const common={p_key:o.key,p_reason:reason(why)};let args:Params;
  if(command==='C05')args={...common,p_adjusted_on:date(adjusted)};
  else if(command==='C06')args={...common,p_mode:o.due.mode==='unknown'?'confirm':'revise',p_due_minor:amount(due)};
  else if(command==='C07'){if(!confirmed)throw Error('Confirme a isenção real do fornecedor.');args={...common,p_supplier_waiver_confirmed:true};}
  else if(command==='C08'){if(!confirmed)throw Error('Confirme a redução real da obrigação.');args={...common,p_due_minor:amount(due),p_supplier_reduction_confirmed:true};}
  else if(command==='C09')args={...common,p_due:unknown?{mode:'unknown',amount_minor:null}:{mode:'confirmed',amount_minor:amount(due)}};
  else if(command==='C11'){if(!selected.length)throw Error('Selecione uma associação para liberar.');args={...common,p_allocation_ids:selected};}
  else if(command==='C13'){if(!confirmed)throw Error('Confirme a destinação e o encerramento da obrigação.');args={...common,p_obligation_closed_confirmed:true,p_proofs:o.evidence.map(e=>({allocation_id:e.allocation_id,refund_transaction_ids:proofs.filter(p=>p.startsWith(e.allocation_id+':')).map(p=>p.split(':')[1])}))};}
  else if(command==='C14'){const {direction:unused,nature:unusedNature,...override}=terms;void unused;void unusedNature;args={...common,p_override:{...override,name:reason(terms.name),forecast:{mode:terms.forecast.mode,amount_minor:terms.forecast.mode==='unknown'?null:amount(forecast,true)}},p_intent:intent||null};}
  else {
   if(!additions.length||(command==='C12'&&(!previous||additions.length!==1)))throw Error('Escolha explicitamente a evidência e a associação anterior quando aplicável.');
   const p_override=overrideResource?{payment:{medium:o.conditions.payment.medium,account_id:null,card_id:null}}:{};
   if(command==='C12')args={...common,p_previous_allocation_id:previous,p_replacement:{...additions[0],replaces_allocation_id:previous},p_override};
   else args={...common,p_allocations:additions,p_due_confirmation:confirmed?{mode:'confirmed',amount_minor:amount(due)}:null,p_override,p_accept_excess:acceptExcess};
  }
  return{command,title:'Decisão sobre ocorrência',args};
 });
 const toggle=(values:string[],value:string,onChange:(v:string[])=>void)=>onChange(values.includes(value)?values.filter(x=>x!==value):[...values,value]);
 return <form className="access-form rec-form" onSubmit={form.onSubmit} noValidate>
  <p><strong>{o.conditions.name}</strong> · nominal {civilLabel(o.nominal_on)} · ajustada {civilLabel(o.adjusted_on)}</p>
  {command==='C05'&&<label>Nova data ajustada<input type="date" value={adjusted} onChange={e=>setAdjusted(e.target.value)}/></label>}
  {(command==='C06'||command==='C08'||(command==='C09'&&!unknown)||(command==='C10'&&confirmed))&&<AmountInput label="Novo valor devido confirmado (R$)" value={due} onChange={setDue}/>}
  {command==='C09'&&<label className="ledger-check"><input type="checkbox" checked={unknown} onChange={e=>setUnknown(e.target.checked)}/>Reabrir aguardando confirmação do devido, sem inventar valor</label>}
  {(command==='C07'||command==='C08')&&<label className="ledger-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{command==='C07'?'O fornecedor concedeu isenção integral; isto não é pagamento.':'O fornecedor reduziu de fato a obrigação; os pagamentos anteriores permanecem.'}</label>}
  {command==='C10'&&<>{o.due.mode==='unknown'&&<label className="ledger-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Confirmar também o devido nesta decisão</label>}<label className="ledger-check"><input type="checkbox" checked={acceptExcess} onChange={e=>setAcceptExcess(e.target.checked)}/>Reconheço eventual excesso; nenhum crédito será criado</label></>}
  {(command==='C10'||command==='C12')&&<>{command==='C12'&&<label>Associação anterior a substituir<select value={previous} onChange={e=>{setPrevious(e.target.value);setAdditions([]);}}><option value="">Escolha a associação</option>{o.evidence.map(e=><option key={e.allocation_id} value={e.allocation_id}>Origem de {civilLabel(String(e.source.effective_on))} · {e.valid_at_cutoff?'Efetiva':'Revisão necessária'}</option>)}</select></label>}
   <EvidencePicker key={previous||'new'} rpc={rpc} snapshot={snapshot} occurrence={o} cards={options.cards} readOrigins={readOrigins} previous={command==='C12'?o.evidence.find(e=>e.allocation_id===previous):undefined} replacement={command==='C12'} change={setAdditions}/>
   <label className="ledger-check"><input type="checkbox" checked={overrideResource} onChange={e=>setOverrideResource(e.target.checked)}/>Remover explicitamente o recurso esperado apenas desta ocorrência para aceitar outra conta/cartão próprio</label></>}
  {command==='C11'&&<fieldset><legend>Associações correntes</legend>{o.evidence.map(e=><label className="ledger-check" key={e.allocation_id}><input type="checkbox" checked={selected.includes(e.allocation_id)} onChange={()=>toggle(selected,e.allocation_id,setSelected)}/>Liberar <Money minor={e.amount_minor}/> de {civilLabel(String(e.source.effective_on))}</label>)}<p>Liberação preserva pagamentos, compras e histórico; não desfaz dinheiro.</p></fieldset>}
  {command==='C13'&&<fieldset><legend>Provas reais de estorno</legend>{o.evidence.map(e=><section key={e.allocation_id}><h3>Compra de {civilLabel(String(e.source.effective_on))}</h3>{(Array.isArray(e.source.refunds)?e.source.refunds:[]).map(v=>{const refund=v as Params,token=e.allocation_id+':'+String(refund.id);return <label key={token} className="ledger-check"><input type="checkbox" disabled={refund.effective!==true} checked={proofs.includes(token)} onChange={()=>toggle(proofs,token,setProofs)}/>Estorno de <Money minor={String(refund.amount_minor)}/> em {civilLabel(String(refund.effective_on))}{refund.effective!==true?' · Corrigido/inválido':''}</label>;})}</section>)}<label className="ledger-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Confirmei que os estornos se destinam a esta obrigação, encerrada pelo fornecedor, sem ambiguidade nem mera correção de erro.</label><p>O Financeiro conferirá compra, estornos e destinação. Fatura zerada não é prova.</p></fieldset>}
  {command==='C14'&&<><TermsFields value={terms} change={setTerms} snapshot={snapshot} categories={options.categories.items} cards={options.cards} fixedDirection fixedNature/>{terms.forecast.mode!=='unknown'&&<AmountInput label="Valor previsto individual (R$)" value={forecast} onChange={setForecast}/>}<label>Situação operacional individual<select value={intent} onChange={e=>setIntent(e.target.value)}><option value="">Preservar situação</option><option value="paused">Pausar esta ocorrência</option><option value="cancelled">Cancelar acompanhamento individual</option><option value="active">Ativar quando permitido pelo contrato</option></select></label><OptionsStatus options={options}/></>}
  <label>Motivo da decisão<textarea maxLength={300} value={why} onChange={e=>setWhy(e.target.value)}/></label>
  {form.error&&<p role="alert" className="form-error">{form.error}</p>}<button className="button primary">Consultar prévia</button>
 </form>;
}
