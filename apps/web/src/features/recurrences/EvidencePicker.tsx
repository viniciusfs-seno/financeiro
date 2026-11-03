import { useEffect, useState } from 'react';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { array, type Evidence, type Terms } from './contracts';
import { readMovements, record, type Params, type Rpc } from '../ledger/contracts';
import { readCards, type Card } from '../cards/contracts';
import { AmountInput, amount, brl, date } from './fields';
import type { OriginControl, OriginReader } from './origins';

export interface Selection extends Params { origin:Params;amount_minor:string;expected_origin_revision:string;replaces_allocation_id:string|null }
interface Candidate { id:string;description:string;on:string;amount:string;origin:Params;control:OriginControl|undefined;corrected:boolean;resource:string }
export interface EvidenceSubject {conditions:Pick<Terms,'direction'|'payment'>;evidence:readonly Pick<Evidence,'allocation_id'>[];}
export function EvidencePicker({rpc,snapshot,occurrence,cards,readOrigins,previous,replacement,change}:{rpc:Rpc;snapshot:AccountSnapshot;occurrence:EvidenceSubject;cards:Card[];readOrigins?:OriginReader;previous?:Pick<Evidence,'allocation_id'|'source'>;replacement:boolean;change:(v:Selection[])=>void}){
 const cardMode=occurrence.conditions.payment.medium==='card';
 const [from,setFrom]=useState(snapshot.as_of.slice(0,7)+'-01'),[to,setTo]=useState(snapshot.as_of),[card,setCard]=useState(occurrence.conditions.payment.card_id??'');
 const [filter,setFilter]=useState({from,to,card}),[cursor,setCursor]=useState<Params|string|null>(null),[attempt,setAttempt]=useState(0);
 const [loaded,setLoaded]=useState<{items:Candidate[];next:Params|string|null;error:boolean;ready:boolean}>({items:[],next:null,error:false,ready:false});
 const [selection,setSelection]=useState<Record<string,string>>({}),[error,setError]=useState('');
 const queryKey=JSON.stringify([filter,cursor,attempt]);
 useEffect(()=>{if((replacement&&!previous)||(cardMode&&!filter.card))return;const c=new AbortController();let active=true;
  async function load(){
   if(!readOrigins)throw Error('Consulta protegida de origens indisponível.');
   let candidates:Omit<Candidate,'control'>[],next:Params|string|null;
   if(cardMode){const v=readCards(await rpc('get_personal_cards',{p_card_id:filter.card,p_from:filter.from,p_as_of:filter.to,p_before:cursor,p_limit:30},c.signal),snapshot.space_id);const selected=v.cards.find(x=>x.id===filter.card);if(!selected)throw Error('Cartão indisponível');
    // S2 p_from scopes summaries, not transactions. Filter each page locally;
    // retain its cursor even when no purchase in this page matches the period.
    candidates=selected.transactions.filter(t=>t.kind==='purchase'&&t.effective_on>=filter.from&&t.effective_on<=filter.to).map(t=>({id:t.id,description:t.description,on:t.effective_on,amount:t.amount_minor,origin:{kind:'card_purchase',transaction_id:t.id},corrected:t.corrected,resource:selected.settings.name}));next=selected.next_cursor;
   }else{const v=readMovements(await rpc('list_personal_movements',{p_from:filter.from,p_to:filter.to,p_kind:occurrence.conditions.direction,p_account_id:null,p_category_id:null,p_unclassified:false,p_search:null,p_cursor:cursor,p_limit:30},c.signal),snapshot.space_id);
    candidates=v.items.flatMap(t=>{if(t.kind!==occurrence.conditions.direction)return[];const asset=t.lines.find(l=>l.account_kind==='asset');return asset?[{id:asset.id,description:t.description,on:t.effective_on,amount:t.amount_minor,origin:{kind:'bank',entry_id:t.id,account_id:asset.account_id},corrected:t.corrections.some(x=>x.original_entry_id===t.id),resource:asset.account_name}]:[];});next=v.next_cursor;
   }
   if(previous){const ids=array(previous.source.descendants).map(v=>{const child=record(v);return cardMode?child.id:child.line_id;});candidates=candidates.filter(x=>x.id!==previous.source.canonical_id&&ids.includes(x.id));}
   const controls=await readOrigins(cardMode?'card_purchase':'bank',candidates.map(x=>x.id),c.signal);
   const items=candidates.map(x=>({...x,control:controls.find(c=>c.canonical_id===x.id)}));
   if(active)setLoaded(old=>({items:cursor?[...old.items,...items.filter(i=>!old.items.some(p=>p.id===i.id))]:items,next,error:false,ready:true}));
  }
  void load().catch(()=>{if(active){setSelection({});change([]);setLoaded({items:[],next:null,error:true,ready:true});}});return()=>{active=false;c.abort();};
 },[rpc,snapshot.space_id,occurrence.conditions.direction,cardMode,filter,cursor,readOrigins,previous,replacement,queryKey,change]);
 function update(next:Record<string,string>){setSelection(next);try{const values=Object.entries(next).map(([id,value])=>{const c=loaded.items.find(x=>x.id===id);if(!c)throw Error('Atualize a evidência selecionada.');return{origin:c.origin,amount_minor:amount(value),expected_origin_revision:c.control?.revision??'0',replaces_allocation_id:replacement?previous?.allocation_id??null:c.control?.current_allocation_id??null};});change(values);setError('');}catch(e){change([]);setError(e instanceof Error?e.message:'Revise os valores de associação.');}}
 function search(){try{date(from);date(to);if(from>to)throw Error('O início deve preceder o fim.');setSelection({});change([]);setLoaded({items:[],next:null,error:false,ready:false});setCursor(null);setFilter({from,to,card});setAttempt(x=>x+1);setError('');}catch(e){setError(e instanceof Error?e.message:'Revise as datas.');}}
 return <fieldset className="rec-fields"><legend>{replacement?'Escolha explicitamente o substituto legítimo':'Escolha evidências financeiras existentes'}</legend>
  {replacement&&!previous?<p>Escolha primeiro a associação anterior. Não selecionaremos descendentes automaticamente.</p>:<>
   <label>Registros desde<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Registros até<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
   {cardMode&&<label>Cartão das compras<select value={card} onChange={e=>setCard(e.target.value)}><option value="">Escolha o cartão</option>{cards.map(c=><option key={c.id} value={c.id}>{c.settings.name}{c.settings.archived?' · Arquivado':''}</option>)}</select></label>}
   <button type="button" className="button secondary" onClick={search}>Buscar evidências</button>
   {!loaded.ready&&(!cardMode||filter.card)&&<p role="status">Consultando registros e revisões das origens…</p>}
   {loaded.error&&<p role="alert">Não foi possível consultar evidências e revisões. Não presumiremos disponibilidade ou revisão zero. Atualize a busca.</p>}
   {loaded.ready&&!loaded.error&&!loaded.items.length&&<p>Nenhum candidato nesta página/período. Isso não comprova ausência de registros em outro período.</p>}
   {loaded.items.map(c=>{const owned=c.control?.current_allocation_id,own=occurrence.evidence.some(e=>e.allocation_id===owned);const blocked=c.corrected||c.on>snapshot.as_of||!!owned&&!own;
    return <article className="rec-candidate" key={c.id}><label className="ledger-check"><input type="checkbox" disabled={blocked} checked={c.id in selection} onChange={e=>{const next=replacement?{}:{...selection};if(e.target.checked)next[c.id]=brl(c.amount);else delete next[c.id];update(next);}}/>{c.description||'Registro sem descrição'} · {civilLabel(c.on)} · {c.resource}</label><p>Valor do fato: <Money minor={c.amount}/>{c.corrected?' · Original corrigido':owned&&!own?' · Origem ocupada em outro compromisso':own?' · Revisará a magnitude da associação existente':''}</p>
     {c.id in selection&&<AmountInput label={`Valor a associar de ${c.description||'registro'} (R$)`} value={selection[c.id]} onChange={v=>update({...selection,[c.id]:v})}/>}</article>;
   })}
   {loaded.next&&<button type="button" className="button secondary" onClick={()=>setCursor(loaded.next)}>Carregar mais evidências</button>}
   <p>São candidatos para conferência. A prévia do Financeiro valida efetividade, capacidade e ocupação N→1. Capacidade restante não se distribui automaticamente entre ocorrências.</p>
  </>}{error&&<p className="form-error" role="alert">{error}</p>}
 </fieldset>;
}
