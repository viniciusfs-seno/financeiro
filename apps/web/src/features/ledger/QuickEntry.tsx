import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { parseBRL } from '@financeiro/domain';
import type { AccountSnapshot } from '../../auth/contracts';
import { maskCents } from '../../lib/money';
import { accountName, categoryName, readCategories, readMovements, type Params, type Rpc } from './contracts';
import { usePage } from './usePage';

/** One line on Início: amount, description and category, then the usual review dialog. */
export function QuickEntry({ rpc, snapshot, review }: { rpc: Rpc; snapshot: AccountSnapshot; review: (fields: Params) => void }) {
  const accounts = snapshot.accounts.filter(a => !a.archived_at);
  const [kind, setKind] = useState<'expense' | 'income'>('expense'), [amount, setAmount] = useState(''), [description, setDescription] = useState('');
  const [cat, setCat] = useState(''), [chosen, setChosen] = useState(''), [suggested, setSuggested] = useState(''), [error, setError] = useState('');
  const categories = usePage(rpc, 'list_personal_categories', { p_kind: kind, p_include_archived: false, p_limit: 100 }, snapshot.space_id, readCategories);
  // Suggest the account of the latest movement, read from the ledger; nothing is stored for it.
  useEffect(() => {
    const abort = new AbortController(), from = new Date(snapshot.as_of + 'T00:00:00Z');
    from.setUTCDate(from.getUTCDate() - 90);
    rpc('list_personal_movements', { p_from: from.toISOString().slice(0, 10), p_to: snapshot.as_of, p_limit: 1 }, abort.signal)
      .then(value => { const last = readMovements(value, snapshot.space_id).items[0];
        const line = last?.lines.find(l => accounts.some(a => a.id === l.account_id));
        if (line && !abort.signal.aborted) setSuggested(line.account_id); })
      .catch(() => undefined);
    return () => abort.abort();
    // accounts changes identity on every render; the snapshot is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rpc, snapshot]);
  if (!accounts.length) return null;
  const account = chosen || suggested || accounts[0].id;
  function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    try {
      const minor = parseBRL(amount || '0'); if (minor <= 0n) throw new Error('Informe o valor.');
      review({ p_kind: kind, p_account_id: account, p_destination_account_id: null, p_amount_minor: minor.toString(), p_effective_on: snapshot.as_of,
        p_description: description.trim(), p_category_id: cat || null });
    } catch (e) { setError(e instanceof Error ? e.message : 'Revise os campos.'); }
  }
  return <section className="panel personal-panel quick-entry" aria-labelledby="quick-entry-title">
    <h2 id="quick-entry-title">Lançamento rápido</h2>
    <form className="quick-entry-form" noValidate onSubmit={submit}>
      <div className="segmented quick-entry-kind" role="group" aria-label="Tipo">
        {(['expense', 'income'] as const).map(k => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setCat(''); }}>{k === 'expense' ? 'Gasto' : 'Entrada'}</button>)}
      </div>
      <label className="quick-entry-amount">Valor (R$)<input value={amount} onChange={e => setAmount(maskCents(e.target.value))} inputMode="numeric" autoComplete="off" placeholder="0,00" /></label>
      <label className="quick-entry-wide">Descrição<input value={description} onChange={e => setDescription(e.target.value)} autoComplete="off" /></label>
      <label>Categoria<select value={cat} onChange={e => setCat(e.target.value)}><option value="">Sem categoria</option>{categories.items.map(c => <option key={c.id} value={c.id}>{categoryName(c)}</option>)}</select></label>
      <label>Conta<select value={account} onChange={e => setChosen(e.target.value)}>{accounts.map(a => <option key={a.id} value={a.id}>{accountName(a, accounts)}</option>)}</select></label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="ledger-actions"><button className="button primary">Revisar e salvar</button><Link className="text-button" to="/app/novo-lancamento">Mais opções</Link></div>
    </form>
  </section>;
}
