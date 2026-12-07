import { useEffect, useState } from 'react';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { useOperationProtection } from '../../pwa/protection';
import type { Params, Rpc } from '../ledger/contracts';
import { readCards, type Card } from '../cards/contracts';
import { decodeStatement, parseCardStatement, type CardLine } from '../../../../../packages/domain/src/imports.ts';

const statusLabels: Record<string, string> = {
  new: 'Nova', posted: 'Importada', already: 'Já importada antes', future: 'Data futura: fica fora',
  similar: 'Parecida com um lançamento seu', unmatched: 'Estorno sem a compra original: fica fora',
  needs_account: 'Escolha a conta que pagou a fatura', other: 'Crédito não reconhecido: fica fora',
};
const kindLabels = { purchase: 'Compra', payment: 'Pagamento da fatura', refund: 'Estorno', other: 'Crédito' };
const failure = (error: unknown) => {
  const detail = error && typeof error === 'object' ? (error as Params).details : null;
  return detail === 'CARD_REVISION_CONFLICT' ? 'O cartão mudou enquanto você conferia. Confira de novo; nada foi gravado.'
    : detail === 'RESOURCE_NOT_AVAILABLE' ? 'Cartão ou conta indisponível. Confira as escolhas; nada foi gravado.'
    : 'Não foi possível concluir. Nada foi gravado; confira a conexão e tente de novo.';
};

export function CardImport({ rpc, snapshot, file, encoding, afterWrite }: { rpc: Rpc; snapshot: AccountSnapshot; file: File; encoding: 'utf-8' | 'windows-1252'; afterWrite: () => Promise<unknown> }) {
  const accounts = snapshot.accounts.filter(a => !a.archived_at);
  const [cards, setCards] = useState<Card[] | null>(null), [card, setCard] = useState(''), [account, setAccount] = useState('');
  const [lines, setLines] = useState<CardLine[]>([]), [statuses, setStatuses] = useState<Record<string, string> | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(new Set()), [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useOperationProtection(busy);

  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        const text = decodeStatement(new Uint8Array(await file.arrayBuffer()), encoding);
        const parsed = parseCardStatement(text);
        const view = readCards(await rpc('get_personal_cards', { p_card_id: null, p_horizon: null, p_before: null }, abort.signal), snapshot.space_id);
        const active = view.cards.filter(c => !c.settings.archived);
        if (abort.signal.aborted) return;
        setLines(parsed); setCards(active);
        if (active[0]) { setCard(active[0].id); setAccount(active[0].settings.preferred_account_id ?? accounts[0]?.id ?? ''); }
      } catch (e) { if (!abort.signal.aborted) setError(e instanceof Error && !('details' in e) ? e.message : 'Não foi possível ler a fatura ou os cartões.'); }
    })();
    return () => abort.abort();
  }, [file, encoding, rpc, snapshot.space_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sent = lines.filter(l => l.kind !== 'other');
  async function run(confirm: boolean) {
    setBusy(true); setError('');
    try {
      const value = await rpc('import_personal_card_statement', { p_card_id: card, p_account_id: account || null, p_confirm: confirm,
        p_lines: sent.map(({ key, kind, amount_minor, effective_on, description, target }) => ({ key, kind, amount_minor, effective_on, description, ...(target ? { target } : {}), ...(accepted.has(key) ? { accept_similar: true } : {}) })) },
        AbortSignal.timeout(30000)) as { lines?: { key: string; status: string }[]; posted?: number };
      if (!Array.isArray(value?.lines)) throw new Error();
      setStatuses(Object.fromEntries(value.lines.map(l => [l.key, l.status])));
      if (confirm) { setDone(value.posted ?? 0); await afterWrite(); }
    } catch (e) { setError(failure(e)); }
    finally { setBusy(false); }
  }

  if (error && !lines.length) return <p role="alert" className="form-error">{error}</p>;
  if (!cards) return <p role="status">Lendo a fatura…</p>;
  if (!cards.length) return <p className="callout">Cadastre o cartão em Cartões antes de importar a fatura.</p>;
  const status = (l: CardLine) => l.kind === 'other' ? 'other' : statuses?.[l.key];
  const count = (s: string) => lines.filter(l => status(l) === s).length;
  const fresh = lines.filter(l => status(l) === 'new' || (status(l) === 'similar' && accepted.has(l.key)));
  const total = (kind: CardLine['kind']) => fresh.filter(l => l.kind === kind).reduce((s, l) => s + BigInt(l.amount_minor), 0n).toString();

  return <section className="card-import" aria-label="Importar fatura do cartão">
    <p>{lines.length} lançamentos na fatura. Cada linha é reconhecida pela data, valor e descrição: importar o mesmo arquivo de novo, em CSV ou OFX, não duplica.</p>
    <fieldset disabled={busy || done !== null} className="card-import-choices">
      <label>Cartão<select value={card} onChange={e => { setCard(e.target.value); setStatuses(null); }}>{cards.map(c => <option key={c.id} value={c.id}>{c.settings.name}</option>)}</select></label>
      <label>Conta que pagou a fatura<select value={account} onChange={e => { setAccount(e.target.value); setStatuses(null); }}><option value="">Nenhuma</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    </fieldset>
    <p className="onboarding-note">O pagamento quita primeiro as faturas que o app conhece. O que ele não conhece vira um lançamento “Compras anteriores ao app”. Por isso, deixe o pagamento de fatura fora da importação do extrato da conta.</p>
    {error && <p role="alert" className="form-error">{error}</p>}
    {!statuses && <button type="button" className="button primary" disabled={busy} onClick={() => void run(false)}>Conferir fatura</button>}
    {statuses && <>
      {done === null
        ? <p className="import-summary" role="status"><strong>{fresh.length} para importar</strong> · compras <Money minor={total('purchase')} /> · estornos <Money minor={total('refund')} /> · pagamentos <Money minor={total('payment')} /> · {count('already')} já importadas · {count('similar')} parecidas · {count('future') + count('unmatched') + count('other') + count('needs_account')} ficam fora</p>
        : <p className="import-summary" role="status"><strong>{done} lançamentos importados.</strong> Confira em Cartões.</p>}
      <ul className="card-import-lines">{lines.map(l => <li key={l.key} className={status(l)}>
        <span><strong>{l.description}</strong><small>{civilLabel(l.effective_on)} · {kindLabels[l.kind]} · {statusLabels[status(l) ?? 'new']}</small></span>
        <Money minor={l.amount_minor} prefix={l.kind === 'purchase' ? '− ' : '+ '} />
        {status(l) === 'similar' && done === null && <label className="ledger-check"><input type="checkbox" checked={accepted.has(l.key)} onChange={e => setAccepted(s => { const n = new Set(s); if (e.target.checked) n.add(l.key); else n.delete(l.key); return n; })} />Lançar mesmo assim</label>}
      </li>)}</ul>
      {done === null && <div className="ledger-actions"><button type="button" className="button primary" disabled={busy || !fresh.length} onClick={() => void run(true)}>Importar {fresh.length} lançamentos</button><button type="button" className="button secondary" disabled={busy} onClick={() => void run(false)}>Conferir de novo</button></div>}
    </>}
  </section>;
}
