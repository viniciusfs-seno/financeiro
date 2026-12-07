import { useCallback, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { parseBRL, parseCivilDate } from '@financeiro/domain';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { usePreferences } from '../../components/preferences';
import { civilLabel, maskCents } from '../../lib/money';
import { readCategories, labels, record, type Params, type Rpc, accountName, categoryName } from './contracts';
import { usePage } from './usePage';
import { OperationDialog } from './OperationDialog';

// initial: fields from the quick entry on Início; the dialog opens straight at the review.
export function NewMovement({ rpc, snapshot, after, close, signOut, initial }: { rpc: Rpc; snapshot: AccountSnapshot; after: (result: Params) => Promise<void>; close: (confirmed: boolean) => void; signOut: () => void; initial?: Params }) {
  const [kind, setKind] = useState(String(initial?.p_kind ?? 'expense')), [amount, setAmount] = useState(initial ? maskCents(String(initial.p_amount_minor)) : ''), [date, setDate] = useState(String(initial?.p_effective_on ?? snapshot.as_of));
  const [account, setAccount] = useState(String(initial?.p_account_id ?? '')), [destination, setDestination] = useState(''), [description, setDescription] = useState(String(initial?.p_description ?? '')), [cat, setCat] = useState(String(initial?.p_category_id ?? ''));
  const [error, setError] = useState(''); const { hidden, setHidden } = usePreferences();
  const [similar, setSimilar] = useState<Similar[]>([]), [different, setDifferent] = useState(false);
  // Same type, amount and account within one day: ask before posting. Advisory only, so a failed
  // lookup never blocks the person.
  const checkSimilar = useCallback(async (fields: Params, signal: AbortSignal) => {
    setSimilar([]); setDifferent(false);
    try {
      const result = record(await rpc('find_similar_personal_movements', { p_kind: fields.p_kind, p_account_id: fields.p_account_id,
        p_amount_minor: fields.p_amount_minor, p_effective_on: fields.p_effective_on }, signal));
      if (!signal.aborted && Array.isArray(result.items)) setSimilar(result.items.map(item => {
        const s = record(item);
        return { id: String(s.id), effective_on: String(s.effective_on), description: typeof s.description === 'string' ? s.description : '',
          amount_minor: String(s.amount_minor), category_name: typeof s.category_name === 'string' ? s.category_name : null };
      }));
    } catch { /* advisory */ }
    return null;
  }, [rpc]);
  const accounts = snapshot.accounts.filter(a => !a.archived_at);
  const categories = usePage(rpc, 'list_personal_categories', { p_kind: kind === 'income' ? 'income' : 'expense', p_include_archived: false, p_limit: 100 }, snapshot.space_id, readCategories);
  function fields(event: FormEvent, review: (fields: Params) => void) {
    event.preventDefault(); setError('');
    try {
      const minor = parseBRL(amount); if (minor <= 0n) throw new Error('Informe um valor positivo, dentro do limite suportado.');
      parseCivilDate(date); if (date > snapshot.as_of) throw new Error('A data deve ser até a referência consultada no banco.');
      if (!accounts.some(a => a.id === account)) throw new Error('Escolha uma conta ativa.');
      if (kind === 'transfer' && (!accounts.some(a => a.id === destination) || destination === account)) throw new Error('Escolha uma conta de destino ativa e diferente da origem.');
      if ([...description.replace(/^ +| +$/g, '')].length > 300) throw new Error('Use uma descrição de até 300 caracteres.');
      if (cat && kind !== 'transfer' && !categories.items.some(c => c.id === cat && c.kind === kind && !c.archived_at)) throw new Error('Atualize as categorias e escolha uma opção ativa.');
      review({ p_kind: kind, p_account_id: account, p_destination_account_id: kind === 'transfer' ? destination : null,
        p_amount_minor: minor.toString(), p_effective_on: date, p_description: description.replace(/^ +| +$/g, ''), p_category_id: kind === 'transfer' ? null : cat || null });
    } catch (error) { setError(error instanceof Error ? error.message : 'Revise os campos.'); requestAnimationFrame(() => document.getElementById('movement-fields-error')?.focus()); }
  }
  const accountLabel = (id: unknown) => snapshot.accounts.find(a => a.id === id)?.name ?? 'Conta indisponível';
  return <OperationDialog title="Novo lançamento" rpc={rpc} space={snapshot.space_id} method="post_personal_movement" operation="movement_post" initial={initial} prepareReview={checkSimilar} preparing="Procurando lançamentos parecidos…" blocked={similar.length > 0 && !different} after={after} close={close} signOut={signOut} restoreFocus={() => (document.getElementById('new-movement') ?? document.getElementById('page-title'))?.focus()}
    form={review => accounts.length === 0 ? <><p>Nenhuma conta ativa disponível.</p><Link className="button primary" to="/app/contas/nova">Cadastrar conta</Link></> : <form className="access-form" noValidate onSubmit={e => fields(e, review)}>
      <Link className="text-button" to="/app/cartoes">Compra no cartão ou pagamento de fatura</Link>
      <label>Tipo de lançamento<select value={kind} onChange={e => { setKind(e.target.value); setCat(''); }}>{['expense', 'income', 'transfer'].map(k => <option key={k} value={k}>{labels[k]}</option>)}</select></label>
      <label>Valor (R$)<input value={amount} onChange={e => setAmount(maskCents(e.target.value))} type={hidden ? 'password' : 'text'} inputMode="decimal" autoComplete="off" required /></label><button type="button" className="text-button" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? 'Mostrar valores' : 'Ocultar valores'}</button>
      <label>{kind === 'transfer' ? 'Conta de origem' : 'Conta'}<select value={account} onChange={e => setAccount(e.target.value)} required><option value="">Escolha uma conta</option>{accounts.map(a => <option key={a.id} value={a.id}>{accountName(a, accounts)}</option>)}</select></label>
      {kind === 'transfer' && (accounts.length < 2 ? <p>Cadastre uma segunda conta para transferir. <Link to="/app/contas/nova">Adicionar conta</Link></p> : <label>Conta de destino<select value={destination} onChange={e => setDestination(e.target.value)} required><option value="">Escolha o destino</option>{accounts.filter(a => a.id !== account).map(a => <option key={a.id} value={a.id}>{accountName(a, accounts)}</option>)}</select></label>)}
      <label>Data do lançamento<input type="date" min="1900-01-01" max={snapshot.as_of} value={date} onChange={e => setDate(e.target.value)} required /></label>
      <label>Descrição (opcional)<input value={description} onChange={e => setDescription(e.target.value)} autoComplete="off" /></label>
      {kind !== 'transfer' && <><label>Categoria (opcional)<select value={cat} onChange={e => setCat(e.target.value)}><option value="">Não classificado</option>{categories.items.map(c => <option key={c.id} value={c.id}>{categoryName(c)}</option>)}</select></label>{categories.loading && <p role="status">Consultando categorias…</p>}{categories.error && <p role="alert">Não conseguimos consultar as categorias. <button type="button" className="text-button" onClick={categories.reload}>Tentar novamente</button></p>}{categories.next_cursor && <button type="button" className="text-button" disabled={categories.loading} onClick={categories.more}>Carregar mais categorias</button>}</>}
      <p className="onboarding-note">Referência: {civilLabel(snapshot.as_of)} · {snapshot.timezone}. Transferências não geram receita ou despesa.</p>
      {error && <p role="alert" tabIndex={-1} id="movement-fields-error" className="form-error">{error}</p>}<div className="access-actions"><button className="button primary" disabled={kind === 'transfer' && accounts.length < 2}>Revisar lançamento</button><button type="button" className="button secondary" onClick={() => close(false)}>Cancelar</button></div>
    </form>}
    review={r => <><dl className="review-list"><div><dt>Tipo</dt><dd>{labels[String(r.p_kind)]}</dd></div><div><dt>Valor</dt><dd><Money minor={String(r.p_amount_minor)} /></dd></div><div><dt>Conta</dt><dd>{accountLabel(r.p_account_id)}</dd></div>{r.p_kind === 'transfer' && <div><dt>Destino</dt><dd>{accountLabel(r.p_destination_account_id)}</dd></div>}<div><dt>Data</dt><dd>{civilLabel(String(r.p_effective_on))}</dd></div><div><dt>Descrição</dt><dd>{String(r.p_description) || 'Sem descrição'}</dd></div><div><dt>Categoria</dt><dd>{r.p_kind === 'transfer' ? 'Não se aplica' : categories.items.find(c => c.id === r.p_category_id)?.name ?? 'Não classificado'}</dd></div></dl>
      {similar.length > 0 && <div className="callout duplicate-warning" role="alert"><p><strong>Parece repetido.</strong> Já existe {similar.length === 1 ? 'um lançamento parecido' : 'lançamentos parecidos'} nesta conta:</p>
        <ul>{similar.map(s => <li key={s.id}>{civilLabel(s.effective_on)} · <Money minor={s.amount_minor} /> · {s.description || 'Sem descrição'}{s.category_name ? ` · ${s.category_name}` : ''}</li>)}</ul>
        <label className="ledger-check"><input type="checkbox" checked={different} onChange={e => setDifferent(e.target.checked)} />É outro lançamento, quero registrar mesmo assim</label></div>}</>} />;
}
interface Similar { id: string; effective_on: string; description: string; amount_minor: string; category_name: string | null }
