import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, CalendarDays } from 'lucide-react';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { civil, envelope, money, readMovements, type Params, type Rpc } from './contracts';
import { usePage } from './usePage';

export function Dashboard({ rpc, snapshot }: { rpc: Rpc; snapshot: AccountSnapshot }) {
  const initial = { from: snapshot.as_of.slice(0, 7) + '-01', to: snapshot.as_of };
  const [draft, setDraft] = useState(initial), [period, setPeriod] = useState(initial), [revision, setRevision] = useState(0);
  const [invalidPeriod, setInvalidPeriod] = useState(false);
  const endInput = useRef<HTMLInputElement>(null);
  const query = JSON.stringify([snapshot.space_id, snapshot.total_balance_minor, period.from, period.to, revision]);
  const [resource, setResource] = useState<{ query: string; summary: Params | null; error: boolean }>({ query: '', summary: null, error: false });
  const summary = resource.query === query ? resource.summary : null, error = resource.query === query && resource.error;
  const recent = usePage(rpc, 'list_personal_movements', { p_from: period.from, p_to: period.to, p_limit: 5 }, snapshot.space_id, readMovements);
  useEffect(() => {
    const abort = new AbortController();
    void rpc('get_personal_period_summary', { p_from: period.from, p_to: period.to }, abort.signal).then(value => {
      const v = envelope(value, snapshot.space_id);
      if (civil(v.from) !== period.from || civil(v.to) !== period.to) throw new Error();
      for (const key of ['opening_balance_minor', 'closing_balance_minor', 'income_minor', 'expense_minor']) money(v[key]);
      if (!abort.signal.aborted) setResource({ query, summary: v, error: false });
    }).catch(() => { if (!abort.signal.aborted) setResource({ query, summary: null, error: true }); });
    return () => abort.abort();
  }, [rpc, snapshot.space_id, period.from, period.to, query]);
  function applyPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.from > draft.to) {
      setInvalidPeriod(true);
      endInput.current?.focus();
      return;
    }
    setInvalidPeriod(false);
    setPeriod(draft);
    setRevision(value => value + 1);
    recent.reload();
  }

  return <><section className="panel personal-panel ledger-summary" aria-labelledby="ledger-period-title">
    <div className="ledger-section-heading"><div><h2 id="ledger-period-title">Resumo do período</h2><p>Receitas e despesas à vista realizadas. Saldos iniciais e transferências não entram nesses indicadores.</p></div></div>
    <form className="ledger-period" onSubmit={applyPeriod}>
      <label>Início do período<input name="period-from" type="date" min="1900-01-01" max={snapshot.as_of} required value={draft.from} onChange={event => {
        setDraft({ ...draft, from: event.target.value });
        setInvalidPeriod(false);
      }} /></label>
      <label>Fim do período<input ref={endInput} name="period-to" type="date" min="1900-01-01" max={snapshot.as_of} required value={draft.to}
        aria-invalid={invalidPeriod || undefined} aria-describedby={invalidPeriod ? 'ledger-period-error' : undefined} onChange={event => {
          setDraft({ ...draft, to: event.target.value });
          setInvalidPeriod(false);
        }} /></label>
      <button className="button secondary"><CalendarDays size={16} aria-hidden="true" />Consultar período</button>
      {invalidPeriod && <p id="ledger-period-error" className="ledger-period-error" role="alert">Informe um fim de período na data inicial ou depois dela.</p>}
    </form>
    {error ? <p role="alert">Não foi possível consultar o período. <button className="text-button" onClick={() => setRevision(v => v + 1)}>Tentar novamente</button></p> : !summary ? <p role="status">Consultando resumo do período…</p> : <><div className="ledger-summary-values"><div><span className="metric-label received-label"><ArrowDownLeft size={17} aria-hidden="true" />Recebido no período</span><strong data-testid="period-income"><Money minor={String(summary.income_minor)} /></strong></div><div><span className="metric-label spent-label"><ArrowUpRight size={17} aria-hidden="true" />Despesa à vista no período</span><strong data-testid="period-expense"><Money minor={String(summary.expense_minor)} /></strong></div></div><div className="ledger-summary-context"><span>Saldo antes de {civilLabel(period.from)}: <Money minor={String(summary.opening_balance_minor)} /></span><span>Saldo até {civilLabel(period.to)}: <Money minor={String(summary.closing_balance_minor)} /></span></div></>}
    <p className="onboarding-note">Saldos incluem todas as contas de ativo, mesmo arquivadas. Pagamentos de fatura não repetem despesa de consumo. Correções recompõem o período original; não são reembolsos. Nenhum valor é uma previsão.</p>
  </section><section className="panel personal-panel ledger-recent"><div className="ledger-section-heading"><h2>Últimos registros no período</h2><Link className="text-button" to="/app/movimentacoes">Ver histórico completo</Link></div>{recent.loading && <p role="status">Consultando últimos registros…</p>}{recent.error && <p role="alert">Histórico recente indisponível. <button className="text-button" onClick={recent.reload}>Tentar novamente</button></p>}{!recent.loading && !recent.error && recent.items.length === 0 && <p>Sem registros neste período. Comece com um <Link to="/app/novo-lancamento">novo lançamento</Link> quando acontecer.</p>}<ul className="ledger-categories">{recent.items.map(m => <li key={m.id} className={m.kind}><Link to={`/app/movimentacoes/${m.id}`}><strong title={m.description || undefined}>{m.description || 'Registro contábil'}</strong><span>{civilLabel(m.effective_on)}</span></Link><Money minor={m.amount_minor} prefix={m.kind === 'expense' ? '− ' : m.kind === 'income' ? '+ ' : ''} /></li>)}</ul></section></>;
}
