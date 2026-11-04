import {useEffect,useState} from 'react';
import type {AccountSnapshot} from '../../auth/contracts';
import {Money} from '../../components/ui';
import {civilLabel} from '../../lib/money';
import {readMovements,type Params,type Rpc} from '../ledger/contracts';
import {usePage} from '../ledger/usePage';
import {readCards,type Card} from '../cards/contracts';
export function PlanningOriginPicker({rpc,snapshot,proof=false,cashOnly=false,change}:{rpc:Rpc;snapshot:AccountSnapshot;proof?:boolean;cashOnly?:boolean;change:(v:Params|null)=>void}){
 const [mode,setMode]=useState<'bank'|'card'>('bank');
 return <fieldset><legend>{proof?'Transferência própria como prova auxiliar':'Referência financeira candidata'}</legend>
  {!proof&&!cashOnly&&<label>Fonte<select value={mode} onChange={e=>{change(null);setMode(e.target.value as 'bank'|'card');}}><option value="bank">Despesa bancária</option><option value="card">Compra de cartão</option></select></label>}
  {mode==='bank'?<BankPicker rpc={rpc} snapshot={snapshot} proof={proof} cashOnly={cashOnly} change={change}/>:<CardPicker rpc={rpc} snapshot={snapshot} change={change}/>}
  <p>A seleção é uma referência. Efetividade, espaço e capacidade serão validados pelo Financeiro na prévia e na confirmação.</p>
 </fieldset>;
}
function BankPicker({rpc,snapshot,proof,cashOnly,change}:{rpc:Rpc;snapshot:AccountSnapshot;proof:boolean;cashOnly:boolean;change:(v:Params|null)=>void}){
 const [from,setFrom]=useState(snapshot.as_of.slice(0,7)+'-01'),[to,setTo]=useState(snapshot.as_of),[kind,setKind]=useState(proof?'transfer':'expense'),[selected,setSelected]=useState('');
 const page=usePage(rpc,'list_personal_movements',{p_from:from,p_to:to,p_kind:kind,p_account_id:null,p_category_id:null,p_unclassified:false,p_search:null,p_limit:30},snapshot.space_id,readMovements);
 useEffect(()=>{if(page.error)change(null);},[page.error,change]);
 function clear(){setSelected('');change(null);}
 return <><div className="rec-fields"><label>Referências desde<input type="date" value={from} max={to} onChange={e=>{clear();setFrom(e.target.value);}}/></label><label>Referências até<input type="date" value={to} max={snapshot.as_of} onChange={e=>{clear();setTo(e.target.value);}}/></label></div>
  {cashOnly&&<label>Saída efetiva<select value={kind} onChange={e=>{clear();setKind(e.target.value);}}><option value="expense">Despesa bancária</option><option value="card_payment">Pagamento de fatura, somente caixa</option></select></label>}
  {page.loading&&<p role="status">Consultando referências…</p>}{page.error?<p role="alert">Leitura indisponível; a seleção foi invalidada. <button type="button" className="text-button" onClick={()=>{clear();page.reload();}}>Consultar referências novamente</button></p>:
  <fieldset disabled={page.loading}><legend>Registros carregados</legend>{page.items.map(m=><label className="ledger-check" key={m.id}><input type="radio" name="planning-bank-reference" checked={selected===m.id} onChange={()=>{setSelected(m.id);change({kind:'bank',entry_id:m.id});}}/>{m.description||'Movimentação sem descrição'} · {civilLabel(m.effective_on)} · <Money minor={m.amount_minor}/></label>)}{!page.loading&&!page.items.length&&<p>Nenhuma referência neste intervalo consultado.</p>}</fieldset>}
  {page.next_cursor&&<button type="button" className="text-button" disabled={page.loading} onClick={()=>{if(page.error)clear();page.more();}}>Carregar mais referências</button>}
 </>;
}
function CardPicker({rpc,snapshot,change}:{rpc:Rpc;snapshot:AccountSnapshot;change:(v:Params|null)=>void}){
 const [card,setCard]=useState(''),[before,setBefore]=useState<string|null>(null),[loaded,setLoaded]=useState<{key:string;cards:Card[];transactions:Card['transactions'];next:string|null;error:boolean}>({key:'',cards:[],transactions:[],next:null,error:false}),[selected,setSelected]=useState('');
 const key=`${card}:${before}`;
 useEffect(()=>{const c=new AbortController();let active=true;
  void rpc('get_personal_cards',{p_card_id:card||null,p_before:before,p_limit:30},c.signal).then(v=>{const view=readCards(v,snapshot.space_id),current=view.cards.find(x=>x.id===card);if(active)setLoaded(old=>({key,cards:view.cards,transactions:before?[...old.transactions,...(current?.transactions??[])]:current?.transactions??[],next:current?.next_cursor??null,error:false}));})
   .catch(()=>{if(active){setSelected('');setLoaded({key,cards:[],transactions:[],next:null,error:true});change(null);}});
  return()=>{active=false;c.abort();};
 },[rpc,snapshot.space_id,card,before,key,change]);
 return <><label>Cartão da compra<select value={card} onChange={e=>{setCard(e.target.value);setBefore(null);setSelected('');change(null);}}><option value="">Escolher cartão</option>{loaded.cards.map(c=><option key={c.id} value={c.id}>{c.settings.name}</option>)}</select></label>
  {loaded.key!==key&&<p role="status">Consultando compras…</p>}{loaded.error&&<p role="alert">Compras indisponíveis; nenhuma seleção será usada.</p>}
  <fieldset disabled={loaded.key!==key||loaded.error}><legend>Compras carregadas</legend>{loaded.transactions.filter(t=>t.kind==='purchase'&&!t.corrected).map(t=><label className="ledger-check" key={t.id}><input type="radio" name="planning-card-reference" checked={selected===t.id} onChange={()=>{setSelected(t.id);change({kind:'card_purchase',transaction_id:t.id});}}/>{t.description||'Compra'} · {civilLabel(t.effective_on)} · <Money minor={t.amount_minor}/></label>)}</fieldset>
  {loaded.next&&<button type="button" className="text-button" disabled={loaded.key!==key} onClick={()=>setBefore(loaded.next)}>Carregar mais compras</button>}
 </>;
}
