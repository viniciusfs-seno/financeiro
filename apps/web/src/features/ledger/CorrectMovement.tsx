import { useState } from 'react';
import { parseBRL, parseCivilDate } from '@financeiro/domain';
import type { AccountSnapshot } from '../../auth/contracts';
import { usePreferences } from '../../components/preferences';
import { Money } from '../../components/ui';
import { civilLabel, maskCents } from '../../lib/money';
import { labels, readCategories, type Movement, type Params, type Rpc, accountName as pickerName } from './contracts';
import { OperationDialog } from './OperationDialog';
import { usePage } from './usePage';

export function CorrectMovement({ rpc, snapshot, item, close, after, signOut }: { rpc: Rpc; snapshot: AccountSnapshot; item: Movement; close: () => void; after: () => Promise<void>; signOut: () => void }) {
  const originalAsset = item.lines.find(l => l.account_kind === 'asset' && (item.kind !== 'transfer' || BigInt(l.amount_minor) < 0n))?.account_id ?? '';
  const [replace, setReplace] = useState(false), [kind, setKind] = useState(item.kind), [reason, setReason] = useState('');
  const originalAmount = BigInt(item.amount_minor);
  const [amount, setAmount] = useState(`${originalAmount / 100n},${(originalAmount % 100n).toString().padStart(2, '0')}`);
  const [date, setDate] = useState(item.effective_on), [account, setAccount] = useState(originalAsset);
  const [destination, setDestination] = useState(item.lines.find(l => l.account_kind === 'asset' && BigInt(l.amount_minor) > 0n)?.account_id ?? '');
  const [description, setDescription] = useState(item.description), [category, setCategory] = useState(item.category_archived_at ? '' : item.category_id ?? ''), [error, setError] = useState('');
  const { hidden, setHidden } = usePreferences();
  const catalog = usePage(rpc, 'list_personal_categories', { p_kind: kind === 'income' ? 'income' : 'expense', p_include_archived: false, p_limit: 100 }, snapshot.space_id, readCategories);
  const active = snapshot.accounts.filter(a => !a.archived_at);
  const accountName = (id: unknown) => snapshot.accounts.find(a => a.id === id)?.name ?? 'Conta indisponível';
  return <OperationDialog title="Corrigir registro" rpc={rpc} space={snapshot.space_id} method="correct_personal_movement" operation="movement_correct" signOut={signOut} after={after} close={close} restoreFocus={() => (document.getElementById('correct-movement') ?? document.querySelector<HTMLElement>('[data-detail-heading]'))?.focus()}
    form={review => <form className="access-form" noValidate onSubmit={e => {
      e.preventDefault(); setError('');
      try {
        const why = reason.replace(/^ +| +$/g, ''); if ([...why].length < 1 || [...why].length > 300) throw new Error('Informe um motivo de 1 a 300 caracteres.');
        let replacement: Params | null = null;
        if (replace) {
          const minor = parseBRL(amount); if (minor < 0n || (kind !== 'opening' && minor === 0n)) throw new Error('Informe um valor positivo; abertura também aceita zero.');
          parseCivilDate(date); if (date > snapshot.as_of) throw new Error('O substituto não pode ter data futura.');
          if (!active.some(a => a.id === account) || (kind === 'transfer' && (!active.some(a => a.id === destination) || destination === account))) throw new Error('Escolha contas ativas; origem e destino devem ser diferentes.');
          if ([...description.replace(/^ +| +$/g, '')].length > 300) throw new Error('Descrição deve ter até 300 caracteres.');
          if (['income', 'expense'].includes(kind) && category && !catalog.items.some(c => c.id === category && c.kind === kind)) throw new Error('Consulte as categorias e selecione uma opção ativa.');
          replacement = { version: 1, kind, account_id: account, destination_account_id: kind === 'transfer' ? destination : null, amount_minor: minor.toString(), effective_on: date,
            description: description.replace(/^ +| +$/g, ''), category_id: ['income', 'expense'].includes(kind) ? category || null : null };
        }
        review({ p_entry_id: item.id, p_reason: why, p_replacement: replacement });
      } catch (error) { setError(error instanceof Error ? error.message : 'Revise os campos.'); document.getElementById('correction-reason')?.focus(); }
    }}>
      <p>O original será preservado. A compensação usa {civilLabel(item.effective_on)} e recompõe os saldos históricos desde essa data. Isso corrige um erro de registro, não um reembolso.</p>
      <label htmlFor="correction-reason">Motivo da correção</label><textarea id="correction-reason" value={reason} onChange={e => setReason(e.target.value)} autoComplete="off" aria-invalid={!!error} aria-describedby={error ? 'correction-error' : undefined} />
      <label className="ledger-check"><input type="checkbox" checked={replace} onChange={e => setReplace(e.target.checked)} />Registrar substituto na mesma operação</label>
      {replace && <><label>Tipo do substituto<select value={kind} disabled={item.kind === 'opening'} onChange={e => { setKind(e.target.value); setCategory(''); }}>{(item.kind === 'opening' ? ['opening'] : ['expense', 'income', 'transfer']).map(k => <option key={k} value={k}>{labels[k]}</option>)}</select></label>
        <label>Valor correto (R$)<input type={hidden ? 'password' : 'text'} inputMode="decimal" value={amount} onChange={e => setAmount(maskCents(e.target.value))} autoComplete="off" /></label><button type="button" className="text-button" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? 'Mostrar valores' : 'Ocultar valores'}</button>
        <label>Conta do substituto<select value={account} disabled={item.kind === 'opening'} onChange={e => setAccount(e.target.value)}><option value="">Escolha uma conta</option>{(item.kind === 'opening' ? snapshot.accounts.filter(a => a.id === originalAsset) : active).map(a => <option key={a.id} value={a.id}>{pickerName(a, snapshot.accounts)}{a.archived_at ? ' · Arquivada: substituto indisponível' : ''}</option>)}</select></label>
        {kind === 'transfer' && <label>Destino do substituto<select value={destination} onChange={e => setDestination(e.target.value)}><option value="">Escolha um destino</option>{active.filter(a => a.id !== account).map(a => <option key={a.id} value={a.id}>{pickerName(a, active)}</option>)}</select></label>}
        <label>Data correta<input type="date" min="1900-01-01" max={snapshot.as_of} value={date} onChange={e => setDate(e.target.value)} /></label><label>Descrição do substituto<input value={description} onChange={e => setDescription(e.target.value)} autoComplete="off" /></label>
        {['income', 'expense'].includes(kind) && <><label>Categoria do substituto<select value={category} onChange={e => setCategory(e.target.value)}><option value="">Não classificado</option>{catalog.items.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{catalog.next_cursor && <button type="button" className="text-button" disabled={catalog.loading} onClick={catalog.more}>Carregar mais categorias</button>}{catalog.error && <p role="alert">Categorias indisponíveis. <button type="button" className="text-button" onClick={catalog.reload}>Atualizar categorias</button></p>}</>}
      </>}{error && <p id="correction-error" role="alert" className="form-error">{error}</p>}<button className="button primary">Revisar correção</button>
    </form>}
    review={r => { const sub = r.p_replacement as Params | null; return <><p>Original: {labels[item.kind]} de <Money minor={item.amount_minor} /> em {civilLabel(item.effective_on)}. Será neutralizado integralmente, sem apagar o registro.</p><dl className="review-list"><div><dt>Ação</dt><dd>{sub ? 'Compensar e registrar substituto' : 'Cancelar registro incorreto'}</dd></div><div><dt>Motivo</dt><dd>{String(r.p_reason)}</dd></div>{sub && <><div><dt>Novo tipo</dt><dd>{labels[String(sub.kind)]}</dd></div><div><dt>Valor correto</dt><dd><Money minor={String(sub.amount_minor)} /></dd></div><div><dt>Conta</dt><dd>{accountName(sub.account_id)}</dd></div>{sub.kind === 'transfer' && <div><dt>Destino</dt><dd>{accountName(sub.destination_account_id)}</dd></div>}<div><dt>Data correta</dt><dd>{civilLabel(String(sub.effective_on))}</dd></div><div><dt>Descrição</dt><dd>{String(sub.description) || 'Sem descrição'}</dd></div><div><dt>Categoria</dt><dd>{['income', 'expense'].includes(String(sub.kind)) ? catalog.items.find(c => c.id === sub.category_id)?.name ?? 'Não classificado' : 'Não se aplica'}</dd></div></>}</dl><p className="form-error">Esta operação recompõe o histórico desde a data original. O motivo, o autor e os vínculos ficam registrados.</p></>; }} />;
}
