import { useCallback, useState } from 'react';
import { formatBRL, parseBRL } from '@financeiro/domain';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { usePreferences } from '../../components/preferences';
import { civilLabel, maskCents } from '../../lib/money';
import { OperationDialog } from '../ledger/OperationDialog';
import { envelope, record, text, type Category, type Params, type Rpc } from '../ledger/contracts';
import { readCards, type Card, type CardTransaction } from './contracts';

export type CardAction = 'create' | 'settings' | 'cycle' | 'purchase' | 'payment' | 'refund' | 'correct' | 'classify';
const labels: Record<CardAction,string> = { create:'Adicionar cartão',settings:'Ajustar cartão',cycle:'Alterar calendário',purchase:'Compra no cartão',payment:'Registrar pagamento',refund:'Registrar estorno',correct:'Corrigir registro',classify:'Classificar compra' };
export function CardForm({ action, card, transaction, invoice, snapshot, categories, moreCategories, categoriesLoading, rpc, close, after, signOut }: {
  action: CardAction; card?: Card; transaction?: CardTransaction; invoice?: string; snapshot: AccountSnapshot;
  categories: Category[]; rpc: Rpc; close: (confirmed: boolean) => void; after: (result: Params) => Promise<void>; signOut: () => void;
  moreCategories?: () => void; categoriesLoading?: boolean;
}) {
  const { hidden } = usePreferences();
  const activeCycle = card?.cycles.filter(c => c.effective_from <= snapshot.as_of).at(-1);
  const [name,setName] = useState(card?.settings.name ?? ''), [limit,setLimit] = useState(card?.settings.limit_minor ? formatBRL(BigInt(card.settings.limit_minor)) : '');
  const [closing,setClosing] = useState(String(activeCycle?.closing_day ?? 10)), [due,setDue] = useState(String(activeCycle?.due_day ?? 17));
  const [date,setDate] = useState(transaction?.effective_on ?? snapshot.as_of), [amount,setAmount] = useState(''), [count,setCount] = useState(String(transaction?.installment_count ?? 1));
  const [description,setDescription] = useState(transaction?.description ?? ''), [reason,setReason] = useState(''), [error,setError] = useState('');
  const [account,setAccount] = useState(card?.settings.preferred_account_id ?? snapshot.accounts.find(a => !a.archived_at)?.id ?? ''), [category,setCategory] = useState(transaction?.category_id ?? '');
  const [archived,setArchived] = useState(card?.settings.archived ?? false), [cancel,setCancel] = useState(false);
  const kind = action === 'correct' ? transaction?.kind : action;
  const financial = ['purchase','payment','refund'].includes(String(kind));
  const monetary = (value: string) => { const n = parseBRL(value); if (n <= 0n) throw new Error(); return n.toString(); };
  function fields(): Params {
    if (action === 'create' || action === 'settings') return { name, limit_minor: limit ? monetary(limit) : null,
      preferred_account_id: account || null, ...(action === 'create' ? { closing_day:Number(closing),due_day:Number(due) } : { archived }) };
    if (action === 'cycle') return { closing_day:Number(closing),due_day:Number(due),effective_from:date };
    if (action === 'classify') return { transaction_id:transaction?.id,category_id:category || null,reason };
    const data: Params = { amount_minor:monetary(amount),effective_on:date,description,
      ...(kind === 'purchase' ? { installment_count:Number(count),category_id:category || null } : {}),
      ...(kind === 'payment' ? { account_id:account,invoice_id:invoice ?? transaction?.items[0]?.invoice_id } : {}),
      ...(kind === 'refund' ? { purchase_root_id:transaction?.purchase_root_id ?? transaction?.id } : {}) };
    return action === 'correct' ? { transaction_id:transaction?.id,reason,replacement:cancel ? null : { kind,...data } } : data;
  }
  const space = snapshot.space_id;
  const prepare = useCallback(async (request: Params, signal: AbortSignal) => {
    const preview = envelope(await rpc('preview_personal_card',request,signal),space);
    if (preview.request_id !== request.p_request_id) throw new Error('Prévia incompatível');
    const before = readCards(preview.before,space), after = readCards(preview.after,space);
    const selected = after.cards.find(c => c.id === request.p_card_id) ?? after.cards.find(c => !before.cards.some(old => old.id === c.id));
    if (!selected) throw new Error('Cartão incompatível');
    const oldCard = before.cards.find(c => c.id === selected.id);
    const changed = selected.invoices.filter(i => { const old = oldCard?.invoices.find(o => o.id === i.id); return !old || old.raw_minor !== i.raw_minor || old.remaining_minor !== i.remaining_minor; });
    return <section className="ledger-review card-preview"><h3>Efeitos validados pelo banco</h3>
      <p>Saldo em contas: <Money minor={before.cash_minor} /> → <Money minor={after.cash_minor} /></p>
      <p>Crédito do cartão após a operação: <Money minor={selected.credit_minor} /></p>
      <p>Passivo líquido do cartão: <Money minor={selected.net_minor} /></p>
      {changed.length > 0 && <><h4>Faturas afetadas</h4><ul>{changed.map(i => <li key={i.id}>Vencimento {civilLabel(i.due_on)} · itens líquidos <Money minor={i.raw_minor} /> · restante <Money minor={i.remaining_minor} /></li>)}</ul></>}
      <p>A prévia é descartada integralmente. Só Confirmar registro grava a operação.</p>
    </section>;
  },[rpc,space]);
  return <OperationDialog title={labels[action]} rpc={rpc} space={snapshot.space_id} method="mutate_personal_card" operation="card_mutate"
    prepareReview={prepare}
    close={close} signOut={signOut} after={after} restoreFocus={() => document.getElementById('page-title')?.focus()}
    form={review => <form className="access-form card-form" onSubmit={event => { event.preventDefault(); try {
      if ((action === 'correct' || action === 'classify') && !reason.trim()) throw new Error();
      const data = action === 'correct' && cancel ? { transaction_id:transaction?.id,reason,replacement:null } : fields();
      review({ p_card_id:card?.id ?? null,p_expected_revision:card?.revision ?? '0',p_action:action,p_data:data });setError('');
    } catch { setError('Confira os campos, o motivo e os valores em reais antes de revisar.'); } }}>
      {(action === 'create' || action === 'settings') && <><label>Nome do cartão<input value={name} maxLength={100} required onChange={e => setName(e.target.value)} /></label>
        <label>Limite informativo em reais (opcional)<input type={hidden ? 'password' : 'text'} autoComplete="off" inputMode="decimal" value={limit} placeholder="Sem limite informado" onChange={e => setLimit(maskCents(e.target.value))} /></label>
        {action === 'create' && <p>Começa sem dívida inicial. Use somente dados fictícios; não informe número, CVV ou senha do cartão.</p>}
        {action === 'settings' && <label><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} />Arquivar cartão (mantém histórico e permite quitar dívida)</label>}</>}
      {(action === 'create' || action === 'cycle') && <><label>Dia de fechamento<input type="number" min={1} max={31} required value={closing} onChange={e => setClosing(e.target.value)} /></label><label>Dia de vencimento<input type="number" min={1} max={31} required value={due} onChange={e => setDue(e.target.value)} /></label><p>Compra no dia do fechamento entra na próxima fatura. Meses curtos usam o último dia; não ajustamos feriados automaticamente.</p></>}
      {action === 'cycle' && <><label>Início da nova regra<input type="date" required value={date} onChange={e => setDate(e.target.value)} /></label><p>Escolha um fechamento futuro da regra atual (dia {activeCycle?.closing_day}). Parcelas já registradas mantêm suas faturas e datas. A alteração vale para novas compras.</p></>}
      {action === 'correct' && <><p>O original será preservado. A compensação usa sua data original e pode recalcular saldos históricos.</p><label><input type="checkbox" checked={cancel} onChange={e => setCancel(e.target.checked)} />Cancelar sem substituto</label><p>Pagamentos reais continuam registrados. Eventual excedente vira crédito do cartão, sem entrada bancária.</p></>}
      {financial && !cancel && <><label>Valor em reais<input type={hidden ? 'password' : 'text'} autoComplete="off" inputMode="decimal" required value={amount} placeholder="0,00" onChange={e => setAmount(maskCents(e.target.value))} /></label><label>Data realizada<input type="date" required max={snapshot.as_of} value={date} onChange={e => setDate(e.target.value)} /></label><label>Descrição{kind === 'refund' ? ' / motivo' : ' (opcional)'}<input required={kind === 'refund'} maxLength={300} value={description} onChange={e => setDescription(e.target.value)} /></label>{kind === 'purchase' && <label>Parcelas<input type="number" min={1} max={120} required value={count} onChange={e => setCount(e.target.value)} /></label>}</>}
      {(['create','settings'].includes(action) || (kind === 'payment' && !cancel)) && <label>{kind === 'payment' ? 'Conta de pagamento' : 'Conta preferida de pagamento'}<select value={account} onChange={e => setAccount(e.target.value)}>{snapshot.accounts.filter(a => !a.archived_at).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      {((kind === 'purchase' && !cancel) || action === 'classify') && <><label>Categoria (opcional)<select value={category} onChange={e => setCategory(e.target.value)}><option value="">Não classificado</option>{category && !categories.some(c => c.id === category && !c.archived_at) && <option value={category} disabled>Categoria arquivada ou não carregada: escolha outra ou remova</option>}{categories.filter(c => c.kind === 'expense' && !c.archived_at).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{moreCategories && <button type="button" className="text-button" disabled={categoriesLoading} onClick={moreCategories}>Carregar mais categorias</button>}</>}
      {['correct','classify'].includes(action) && <label>Motivo da alteração<input required maxLength={300} value={reason} onChange={e => setReason(e.target.value)} /></label>}
      {error && <p role="alert" className="form-error">{error}</p>}<button className="button primary">Revisar operação</button>
    </form>}
    review={request => {
      const data = record(request.p_data), raw = data.replacement ? record(data.replacement) : data;
      return <section className="ledger-review card-review"><h3>{card?.settings.name ?? name}</h3><p>{labels[action]}</p>
        {action === 'correct' && transaction && <p>Original: <Money minor={transaction.amount_minor} /> em {civilLabel(transaction.effective_on)}. Será preservado com vínculo de correção.</p>}
        {raw.amount_minor ? <p>Valor: <Money minor={text(raw.amount_minor)} /></p> : null}
        {raw.effective_on ? <p>Data: {civilLabel(text(raw.effective_on))}</p> : null}
        {raw.description ? <p>Descrição / motivo: {text(raw.description)}</p> : null}
        {raw.effective_from ? <p>Início da nova regra: {civilLabel(text(raw.effective_from))}</p> : null}
        {kind === 'purchase' && raw.installment_count ? <p>Parcelas: {String(raw.installment_count)} · categoria: {categories.find(c => c.id === raw.category_id)?.name ?? (raw.category_id ? 'Categoria vinculada não carregada' : 'Não classificado')}</p> : null}
        {kind === 'payment' && raw.account_id ? <p>Conta de pagamento: {snapshot.accounts.find(a => a.id === raw.account_id)?.name ?? 'Conta indisponível'} · {String(raw.account_id).slice(-8)}</p> : null}
        {['create','settings'].includes(action) && <><p>Limite informativo: {data.limit_minor ? <Money minor={text(data.limit_minor)} /> : 'Não informado'}</p><p>Conta preferida: {snapshot.accounts.find(a => a.id === data.preferred_account_id)?.name ?? 'Sem preferência'}</p></>}
        {data.reason ? <p>Motivo: {text(data.reason)}</p> : null}
        {action === 'correct' && data.replacement === null && <p>Cancelamento sem substituto, com compensação rastreável.</p>}
        {kind === 'payment' && <p>Reduz caixa e dívida. Não cria uma nova despesa de consumo.</p>}
        {kind === 'refund' && <p>Crédito na data do estorno. Não representa recebimento bancário.</p>}
        {['create','settings','cycle','classify'].includes(action) && <p>{action === 'classify' ? `Categoria: ${categories.find(c => c.id === data.category_id)?.name ?? 'Não classificado'}` : `${data.name ?? ''} · ${data.closing_day ? `Fechamento ${data.closing_day}; vencimento ${data.due_day}` : data.archived ? 'Arquivado' : 'Ativo'}`}</p>}
      </section>;
    }} />;
}
