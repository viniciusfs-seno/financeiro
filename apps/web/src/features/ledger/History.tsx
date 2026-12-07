import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { labels, categoryLabel, readCategories, readMovements, type Movement, type Rpc, accountName } from './contracts';
import { usePage } from './usePage';
import { MovementDetail } from './MovementDetail';

function accountPath(item: Movement) {
  if (item.kind.startsWith('card_')) return item.lines.filter(line => ['asset','liability'].includes(line.account_kind))
    .sort((a,b) => BigInt(a.amount_minor)<BigInt(b.amount_minor) ? -1 : 1).map(line => line.account_name).join(' → ');
  const assets = item.lines.filter(line => line.account_kind === 'asset');
  if (item.kind === 'transfer') assets.sort((a, b) => BigInt(a.amount_minor) < BigInt(b.amount_minor) ? -1 : 1);
  return assets.map(line => line.account_name).join(' → ');
}

export function History({ rpc, snapshot, detailId, closeDetail, afterWrite, signOut }: { rpc: Rpc; snapshot: AccountSnapshot; detailId?: string; closeDetail: () => void; afterWrite: () => Promise<unknown>; signOut: () => void }) {
  const initial = { p_from: snapshot.as_of.slice(0, 7) + '-01', p_to: snapshot.as_of, p_kind: '', p_account_id: '', category: '', p_search: '' };
  const [draft, setDraft] = useState(initial), [filters, setFilters] = useState(initial);
  const catalog = usePage(rpc, 'list_personal_categories', { p_include_archived: true, p_limit: 100 }, snapshot.space_id, readCategories);
  const page = usePage(rpc, 'list_personal_movements', { p_from: filters.p_from, p_to: filters.p_to, p_kind: filters.p_kind || null, p_account_id: filters.p_account_id || null,
    p_category_id: filters.category && filters.category !== 'none' ? filters.category : null, p_unclassified: filters.category === 'none', p_search: filters.p_search || null, p_limit: 30 }, snapshot.space_id, readMovements);
  const apply = (e: FormEvent) => { e.preventDefault(); setFilters({ ...draft }); page.reload(); };
  return <><p className="ledger-caption">Filtros por categoria e não classificados abrangem receitas e despesas à vista. <Link to="/app/cartoes">Classificação de compras no cartão</Link></p><section className="panel ledger-filters"><form onSubmit={apply}>
    <div className="ledger-filter-grid"><label>De<input type="date" min="1900-01-01" max={snapshot.as_of} required value={draft.p_from} onChange={e => setDraft({ ...draft, p_from: e.target.value })} /></label><label>Até<input type="date" min="1900-01-01" max={snapshot.as_of} required value={draft.p_to} onChange={e => setDraft({ ...draft, p_to: e.target.value })} /></label>
      <label>Tipo<select value={draft.p_kind} onChange={e => setDraft({ ...draft, p_kind: e.target.value })}><option value="">Todos os tipos</option>{Object.entries(labels).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></label>
      <label>Conta do histórico<select value={draft.p_account_id} onChange={e => setDraft({ ...draft, p_account_id: e.target.value })}><option value="">Todas as contas</option>{snapshot.accounts.map(a => <option key={a.id} value={a.id}>{accountName(a, snapshot.accounts)}{a.archived_at ? ' · Arquivada' : ''}</option>)}</select></label>
      <label className="ledger-filter-category">Categoria do histórico<select value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value })}><option value="">Todas, inclusive não aplicáveis</option><option value="none">Não classificado</option>{catalog.items.map(c => <option key={c.id} value={c.id}>{c.name} · {labels[c.kind]}{c.archived_at ? ' · Arquivada' : ''}</option>)}</select></label>
      <label>Buscar descrição<input value={draft.p_search} maxLength={100} autoComplete="off" onChange={e => setDraft({ ...draft, p_search: e.target.value })} /></label></div>
      <div className="ledger-actions"><button className="button primary">Aplicar filtros</button><button className="button secondary" type="button" onClick={() => { setDraft(initial); setFilters(initial); page.reload(); }}>Limpar filtros</button>{catalog.next_cursor && <button className="text-button" type="button" disabled={catalog.loading} onClick={catalog.more}>Carregar mais categorias</button>}</div>
    </form>{catalog.error && <p role="alert">Categorias indisponíveis. <button className="text-button" onClick={catalog.reload}>Atualizar categorias</button></p>}</section>
    <p className="ledger-caption">{civilLabel(filters.p_from)} a {civilLabel(filters.p_to)} · {snapshot.timezone}. Consulta ao vivo; novos registros podem exigir atualização. As páginas não são um saldo.</p>
    {page.loading && <p role="status">Consultando movimentações…</p>}
    {page.error && <section className="panel personal-panel"><h2>Não conseguimos consultar os registros</h2><p role="alert">Confira a conexão e os filtros. Nenhuma amostra substitui esta consulta.</p><button className="button secondary" onClick={page.reload}>Tentar novamente</button></section>}
    {!page.loading && !page.error && page.items.length === 0 && <section className="panel personal-panel"><h2>Nenhum registro neste período</h2><p>Altere os filtros ou registre uma movimentação. Isso não significa que o saldo das contas seja zero.</p><Link className="button primary" to="/app/novo-lancamento">Registrar movimentação</Link></section>}
    <div className="panel ledger-history">{[...new Set(page.items.map(m => m.effective_on))].map(date => <section className="movement-group" key={date}><h2 className="ledger-date">{civilLabel(date)}</h2><ul className="movement-list">{page.items.filter(m => m.effective_on === date).map(m => <li key={m.id}><Link id={`movement-${m.id}`} className="movement-row ledger-row" to={`/app/movimentacoes/${m.id}`}><span className={`movement-icon ${m.kind}`} aria-hidden="true">{m.kind === 'income' ? '↙' : m.kind === 'transfer' ? '⇄' : '↗'}</span><span className="movement-description"><strong title={m.description || undefined}>{m.description || labels[m.kind] || 'Registro contábil'}</strong><span>{accountPath(m)} · {categoryLabel(m)}</span></span><span className="movement-value"><Money minor={m.amount_minor} prefix={m.kind === 'expense' ? '− ' : m.kind === 'income' ? '+ ' : ''} /><span>{labels[m.kind] ?? m.kind}</span></span></Link></li>)}</ul></section>)}</div>
    {page.next_cursor && <button className="button secondary ledger-more" disabled={page.loading} onClick={page.more}>Carregar mais movimentações</button>}
    {detailId && <MovementDetail key={detailId} rpc={rpc} snapshot={snapshot} entryId={detailId} close={closeDetail} signOut={signOut} changed={() => { page.reload(); }} afterWrite={afterWrite} />}
  </>;
}
