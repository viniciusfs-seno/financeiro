import { useState } from 'react';
import { Search, SlidersHorizontal, ArrowRight, X } from 'lucide-react';
import type { MovementKind, MovementView } from '../data/demo';
import { kindLabel, MovementList, PageHeader } from '../components/ui';

export function Movements({ movements, onSelect }: { movements: MovementView[]; onSelect: (entry: MovementView) => void }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [from, setFrom] = useState('2026-10-01');
  const [to, setTo] = useState('2026-10-14');
  const [expanded, setExpanded] = useState(false);
  const filtered = movements.filter(m => (kind === 'all' || m.kind === kind) &&
    m.description.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')) &&
    (!from || m.date >= from) && (!to || m.date <= to));
  function clear() { setQuery(''); setKind('all'); setFrom('2026-10-01'); setTo('2026-10-14'); }
  return <><PageHeader title="Movimentações" subtitle="Cada registro tem seu lugar. E sua história." />
    <section className="panel movements-panel" aria-label="Histórico demonstrativo">
      <div className="filter-bar"><label className="search-field"><Search size={19} aria-hidden="true" /><span className="sr-only">Buscar movimentação</span><input placeholder="Buscar na amostra" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <label className="type-filter"><span className="sr-only">Tipo de movimentação</span><select value={kind} onChange={e => setKind(e.target.value)}><option value="all">Todos os tipos</option>{Object.entries(kindLabel).map(([key, value]) => <option key={key} value={key as MovementKind}>{value}</option>)}</select></label>
        <button className="button secondary filter-toggle" aria-expanded={expanded} aria-controls="date-filters" onClick={() => setExpanded(!expanded)}><SlidersHorizontal size={17} aria-hidden="true" /> Período</button>
      </div>
      {expanded && <div className="date-filters" id="date-filters"><label>De<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><ArrowRight size={16} aria-hidden="true" /><label>Até<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label><button className="text-link" onClick={clear}><X size={15} aria-hidden="true" /> Limpar filtros</button>{from && to && from > to && <p role="alert">A data inicial deve vir antes da final.</p>}</div>}
      <div className="list-meta"><span>{filtered.length} {filtered.length === 1 ? 'registro' : 'registros'} na amostra</span><span>Valores em reais · BRL</span></div>
      {filtered.length ? <MovementList movements={filtered} onSelect={onSelect} /> : <div className="filter-empty"><Search size={28} aria-hidden="true" /><h2>Nada por aqui com esses filtros</h2><p>Tente outra descrição, tipo ou período.</p><button className="button secondary" onClick={clear}>Limpar filtros</button></div>}
    </section><p className="page-footnote">Abertura é patrimônio inicial. Transferência só muda o dinheiro de lugar.</p>
  </>;
}
