import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CreditCard, CalendarDays, Plus } from 'lucide-react';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { readCategories, type Rpc } from '../ledger/contracts';
import { usePage } from '../ledger/usePage';
import { CardForm, type CardAction } from './CardForm';
import { readCards, type Card, type CardsView, type CardTransaction } from './contracts';

const labels = { purchase:'Compra',payment:'Pagamento',refund:'Estorno',reverse:'Desfeito' };
export function Cards({ rpc, snapshot, signOut, afterWrite, compact = false }: {
  rpc: Rpc; snapshot: AccountSnapshot; signOut: () => void; afterWrite: () => Promise<unknown>; compact?: boolean;
}) {
  const [search,setSearch] = useSearchParams(), selectedId = compact ? null : search.get('cartao');
  const [horizon,setHorizon] = useState(''), [before,setBefore] = useState<string | null>(null), [revision,setRevision] = useState(0);
  const [loaded,setLoaded] = useState<{ key:string; view?:CardsView; error?:boolean }>({ key:'' });
  const [accountReadFailed,setAccountReadFailed] = useState(false);
  const [dialog,setDialog] = useState<{ action:CardAction; card?:Card; transaction?:CardTransaction; invoice?:string } | null>(null);
  const categories = usePage(rpc,'list_personal_categories',{ p_kind:'expense',p_include_archived:true,p_limit:100 },snapshot.space_id,readCategories);
  const key = JSON.stringify([selectedId,horizon,before,revision,snapshot.space_id,snapshot.total_balance_minor]);
  useEffect(() => {
    const abort = new AbortController(); let active = true;
    void rpc('get_personal_cards',{ p_card_id:selectedId,p_horizon:horizon || null,p_before:before },abort.signal)
      .then(value => { const view = readCards(value,snapshot.space_id); if (active) setLoaded({ key,view }); })
      .catch(() => { if (active) setLoaded(old => ({ key,error:true,view:old.view })); });
    return () => { active = false;abort.abort(); };
  },[rpc,selectedId,horizon,before,revision,snapshot.space_id,key]);
  useEffect(() => {
    if (selectedId && loaded.key === key && !dialog) document.getElementById('selected-card-heading')?.focus();
  },[selectedId,loaded.key,key,dialog]);
  function reload() { setBefore(null);setRevision(v => v + 1); }
  // A background balance refresh must never unmount an open financial draft.
  // Actor changes unmount this entire tree in SessionSpace; no cross-user cache.
  if (loaded.key !== key && !dialog) return <section className="panel personal-panel"><p role="status">Consultando cartões e compromissos…</p></section>;
  if (!loaded.view || (loaded.error && !dialog)) return <section className="panel personal-panel"><p role="alert">Não foi possível consultar os cartões. Nenhuma amostra substitui seus dados.</p><button className="button secondary" onClick={reload}>Tentar novamente</button></section>;
  const view = loaded.view, card = view.cards.find(c => c.id === selectedId);
  const select = (id: string | null) => { setBefore(null);setSearch(id ? { cartao:id } : {}); };
  const activeCycle = card?.cycles.filter(c => c.effective_from <= view.today).at(-1);
  const amountDebt = (card:Card) => card.invoices.reduce((sum,i) => sum+BigInt(i.remaining_minor),0n).toString();
  return <section className="cards-section" aria-label={compact ? 'Compromissos de cartões' : 'Cartões e calendário'}>
    {accountReadFailed && <p className="form-error" role="alert">Não foi possível atualizar as contas manuais. Use Atualizar saldos e consulte os registros antes de iniciar outro pedido.</p>}
    {(compact || (!selectedId && view.cards.length > 0)) && <div className="personal-grid cards-summary"><article className="panel personal-panel"><span className="eyebrow">CONSUMO NO PERÍODO</span><h2><Money minor={view.consumption_minor} /></h2><p>À vista + crédito, líquidos de correções/estornos. Compra conta uma vez.</p><p>{civilLabel(view.from)} a {civilLabel(view.as_of)}</p><p>Fluxo de caixa no período: <Money minor={view.cash_flow_minor} /> (entradas menos saídas; sem abertura patrimonial).</p></article>
      <article className="panel personal-panel"><span className="eyebrow">COMPROMISSOS CONHECIDOS</span><h2><Money minor={view.card_obligations_minor} /></h2><p>Cartões ainda a pagar até {civilLabel(view.horizon)}, incluindo vencidos.</p><p>Créditos de cartões: <Money minor={view.card_credit_minor} /></p></article>
      <article className="panel personal-panel"><span className="eyebrow">CAIXA APÓS COMPROMISSOS</span><h2><Money minor={view.projected_cash_minor} /></h2><p>Caixa realizado hoje: <Money minor={view.cash_minor} />.</p><p>Contas realizadas menos cartões conhecidos até {civilLabel(view.horizon)}. Outras obrigações ainda não estão modeladas.</p></article></div>}
    {compact ? <Link className="button secondary" to="/app/cartoes">Ver cartões e calendário</Link> : <>
      <div className="account-toolbar"><p>Agenda configurada no app, sem conexão com o banco.</p><Link className="button secondary" to="/app/importacoes">Importar fatura</Link><button className="button primary" onClick={() => setDialog({ action:'create' })}><Plus size={18} aria-hidden="true" />Adicionar cartão</button></div>
      <label className="card-horizon">Compromissos até<input type="date" min={view.today} value={horizon || view.horizon} onChange={e => { setHorizon(e.target.value);setBefore(null); }} /></label>
      {!view.cards.length && <section className="panel personal-panel"><CreditCard aria-hidden="true" /><h2>O próximo ciclo começa com clareza.</h2><p>Adicione um cartão sem dívida inicial para organizar compras e vencimentos, ou importe a fatura do banco.</p></section>}
      {!card && <div className="personal-accounts">{view.cards.map(c => <article className={`panel personal-panel credit-card-tile ${c.id === selectedId ? 'selected' : ''}`} key={c.id}>
        <span className="eyebrow">CARTÃO MANUAL{c.settings.archived ? ' · ARQUIVADO' : ''}</span><CreditCard className="card-symbol" aria-hidden="true" /><h2>{c.settings.name}</h2><p>Faturas a pagar <Money minor={amountDebt(c)} /></p><p>Crédito <Money minor={c.credit_minor} /></p>
        {c.settings.limit_minor && <p>Limite informativo <Money minor={c.settings.limit_minor} /> · restante informativo <Money minor={(BigInt(c.settings.limit_minor)-BigInt(c.net_minor)).toString()} /></p>}
        <button className="button secondary" onClick={() => select(c.id)}>Abrir {c.settings.name}</button></article>)}</div>}
      {card && <div className="card-detail"><p>Consumo do espaço no período: <Money minor={view.consumption_minor} /> · fluxo de caixa: <Money minor={view.cash_flow_minor} /> · caixa realizado: <Money minor={view.cash_minor} />.</p><div className="account-toolbar"><div><h2 id="selected-card-heading" tabIndex={-1}>{card.settings.name}</h2><p>Fechamento {activeCycle?.closing_day} · vencimento {activeCycle?.due_day} · revisão {card.revision}</p><p>Faturas a pagar <Money minor={amountDebt(card)} /> · crédito <Money minor={card.credit_minor} /></p></div><div className="ledger-actions">
        {!card.settings.archived && <button className="button primary" onClick={() => setDialog({ action:'purchase',card })}>Nova compra</button>}
        <button className="button secondary" onClick={() => setDialog({ action:'settings',card })}>Ajustar cartão</button>
        {!card.settings.archived && <button className="button secondary" onClick={() => setDialog({ action:'cycle',card })}>Alterar calendário</button>}
        <button className="text-button" onClick={() => select(null)}>Fechar detalhe</button></div></div>
        <details className="panel personal-panel"><summary>Histórico do calendário</summary><ul>{card.cycles.map((v,index) => <li key={v.id}>{index === 0 ? 'Configuração inicial' : `Desde ${civilLabel(v.effective_from)}`}: fechamento {v.closing_day}, vencimento {v.due_day}</li>)}</ul><p>Datas antigas e parcelas já comprometidas são preservadas.</p></details>
        <section className="panel personal-panel"><h3><CalendarDays size={20} aria-hidden="true" /> Calendário de faturas</h3><p>Pagamento parcial mantém o restante na mesma fatura. Não calculamos juros ou rotativo.</p>
          <ul className="card-invoices">{card.invoices.map(i => <li key={i.id}><div><strong>Vence {civilLabel(i.due_on)}</strong><p>Fecha {civilLabel(i.closes_on)} · {i.due_on < view.today && BigInt(i.remaining_minor)>0n ? 'Vencida' : BigInt(i.remaining_minor)>0n ? 'A pagar' : 'Sem saldo a pagar'}</p><p>Itens líquidos <Money minor={i.raw_minor} /> · restante <Money minor={i.remaining_minor} /></p></div>{BigInt(i.remaining_minor)>0n && <button className="button secondary" onClick={() => setDialog({ action:'payment',card,invoice:i.id })}>Pagar fatura de {civilLabel(i.due_on)}</button>}</li>)}</ul>
          {!card.invoices.length && <p>Nenhuma fatura registrada ainda.</p>}
          {card.applications.length>0 && <details><summary>Créditos aplicados entre ciclos</summary><ul>{card.applications.map((a,i) => <li key={i}><Money minor={a.amount_minor} /> · aplicado em {civilLabel(a.applied_on)}<span className="receipt-id"> · {a.source_invoice_id} → {a.target_invoice_id}</span></li>)}</ul></details>}
        </section>
        <section className="panel personal-panel"><h3>Histórico do cartão</h3><p>Compra reconhece consumo integral; pagamento altera só caixa e passivo. Compensações preservam originais.</p><ul className="card-history">{card.transactions.map(t => <li key={t.id}><div><strong>{t.description || labels[t.kind]}</strong><p>{labels[t.kind]} · {civilLabel(t.effective_on)}{t.corrected ? ' · Corrigido (original preservado)' : ''}</p><Money minor={t.amount_minor} />{t.kind==='purchase' && <p>{t.installment_count} parcela(s) · {categories.items.find(c => c.id === t.category_id)?.name ?? (t.category_id ? 'Categoria vinculada' : 'Não classificado')}</p>}</div>
          <div className="ledger-actions">{t.kind!=='reverse' && !t.corrected && <button className="button secondary" onClick={() => setDialog({ action:'correct',card,transaction:t })}>Corrigir registro</button>}
          {t.kind==='purchase' && !t.corrected && <><button className="button secondary" onClick={() => setDialog({ action:'refund',card,transaction:t })}>Registrar estorno</button><button className="text-button" onClick={() => setDialog({ action:'classify',card,transaction:t })}>Classificar compra</button></>}
          <Link className="text-button" to={`/app/movimentacoes/${t.entry_id}`}>Ver partidas</Link></div></li>)}</ul>
          {card.next_cursor && <button className="button secondary" onClick={() => setBefore(card.next_cursor)}>Próxima página do histórico</button>}
          {before && <button className="text-button" onClick={() => setBefore(null)}>Voltar ao início do histórico</button>}
        </section>
      </div>}
      {dialog && <CardForm key={`${dialog.action}:${dialog.transaction?.id ?? ''}:${dialog.invoice ?? ''}`} {...dialog} rpc={rpc} snapshot={snapshot} categories={categories.items}
        moreCategories={categories.next_cursor ? categories.more : undefined} categoriesLoading={categories.loading}
        signOut={signOut} close={confirmed => {
          setDialog(null);reload();
          if (!confirmed) void afterWrite().then(() => setAccountReadFailed(false)).catch(() => setAccountReadFailed(true));
        }} after={async result => {
          const confirmed = readCards(await rpc('get_personal_cards',{ p_card_id:result.card_id },AbortSignal.timeout(15000)),snapshot.space_id);
          if (!confirmed.cards.some(c => c.id === result.card_id && BigInt(c.revision) >= BigInt(String(result.revision)))) throw new Error('Consulta não confirmou cartão');
          await afterWrite();
          setAccountReadFailed(false);
        }} />}
    </>}
  </section>;
}
