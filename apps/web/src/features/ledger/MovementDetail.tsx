import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { civilLabel } from '../../lib/money';
import { categoryLabel, envelope, id, labels, movement, nullableId, nullableText, readCategories, record, text, type Movement, type Params, type Rpc } from './contracts';
import { usePage } from './usePage';
import { OperationDialog } from './OperationDialog';
import { CorrectMovement } from './CorrectMovement';

function ClassificationHistory({ rpc, space, item }: { rpc: Rpc; space: string; item: Movement }) {
  const [rows, setRows] = useState<Params[]>([]), [before, setBefore] = useState<string | null>(null), [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState(false), [version, setVersion] = useState(0);
  useEffect(() => {
    const abort = new AbortController(); let active = true;
    void rpc('list_personal_classification_history', { p_entry_id: item.id, p_before_revision: before, p_limit: 30 }, abort.signal).then(value => {
      const v = envelope(value, space); if (!Array.isArray(v.items)) throw new Error();
      const items = v.items.map(value => { const r = record(value); return { id: id(r.id), revision: text(r.revision), category_id: nullableId(r.category_id), category_name: nullableText(r.category_name), reason: nullableText(r.reason), source: text(r.source), created_by: id(r.created_by), created_at: text(r.created_at) }; });
      const next = nullableText(v.next_revision);
      if (active) { setRows(old => before ? [...old, ...items] : items); setNext(next); }
    }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; abort.abort(); };
  }, [rpc, space, item.id, item.revision, before, version]);
  return <section className="ledger-audit"><h3>Histórico de categoria</h3><p>Classificação atual, inclusive para períodos passados. Alterar categoria não muda valores ou datas.</p>{loading && <p role="status">Consultando trilha…</p>}{error && <p role="alert">Trilha indisponível. <button className="text-button" onClick={() => { setLoading(true); setError(false); setVersion(v => v + 1); }}>Tentar novamente</button></p>}
    <ol>{rows.map(r => <li key={String(r.id)}><strong>Revisão {String(r.revision)} · {r.category_name ? String(r.category_name) : 'Não classificado'}</strong><p>{r.reason ? String(r.reason) : 'Classificação inicial'}</p><small>{new Date(String(r.created_at)).toLocaleString('pt-BR')} · Autor {String(r.created_by)}</small></li>)}</ol>{!loading && !error && rows.length === 0 && <p>Registro legado: revisão zero, sem alterações de categoria.</p>}{next && <button className="button secondary" disabled={loading} onClick={() => { setLoading(true); setError(false); setBefore(next); }}>Carregar mais revisões</button>}</section>;
}

export function MovementDetail({ rpc, snapshot, entryId, close, signOut, changed, afterWrite }: { rpc: Rpc; snapshot: AccountSnapshot; entryId: string; close: () => void; signOut: () => void; changed: () => void; afterWrite: () => Promise<unknown> }) {
  const [item, setItem] = useState<Movement | null>(null), [error, setError] = useState(false), [version, setVersion] = useState(0);
  const [classifying, setClassifying] = useState(false), [cat, setCat] = useState(''), [reason, setReason] = useState(''), [inputError, setInputError] = useState('');
  const [correcting, setCorrecting] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const catalog = usePage(rpc, 'list_personal_categories', { p_kind: item?.kind === 'income' ? 'income' : 'expense', p_include_archived: false, p_limit: 100 }, snapshot.space_id, readCategories);
  useEffect(() => {
    const abort = new AbortController(); controller.current = abort;
    void rpc('get_personal_movement', { p_entry_id: entryId }, abort.signal).then(value => {
      const v = envelope(value, snapshot.space_id), next = movement(v.item, snapshot.space_id); if (next.id !== entryId) throw new Error();
      if (!abort.signal.aborted) setItem(next);
    }).catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => { abort.abort(); controller.current = null; };
  }, [rpc, snapshot.space_id, entryId, version]);
  async function reloadAfter() {
    const signal = controller.current?.signal; if (!signal) throw new Error();
    const value = envelope(await rpc('get_personal_movement', { p_entry_id: entryId }, signal), snapshot.space_id);
    const next = movement(value.item, snapshot.space_id); if (signal.aborted || next.id !== entryId) throw new Error(); setItem(next); changed(); await afterWrite();
  }
  return <Dialog.Root open onOpenChange={open => { if (!open && !classifying && !correcting) close(); }}><Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className="dialog-content composer account-composer ledger-composer" onCloseAutoFocus={e => { e.preventDefault(); (document.getElementById(`movement-${entryId}`) ?? document.getElementById('page-title'))?.focus(); }}>
    <div className="composer-header"><span className="eyebrow">REGISTRO E RASTREABILIDADE</span><Dialog.Title data-detail-heading tabIndex={-1}>Detalhes do lançamento</Dialog.Title><Dialog.Description>Fatos registrados no seu espaço. Valores financeiros não são editados ou excluídos.</Dialog.Description><button className="icon-button account-close" aria-label="Fechar detalhes" onClick={close}><X aria-hidden="true" /></button></div>
    {error ? <><p role="alert">Registro indisponível ou sem autorização. Nenhum dado de outra pessoa será apresentado.</p><button className="button secondary" onClick={() => { setItem(null); setError(false); setVersion(v => v + 1); }}>Tentar novamente</button></> : !item ? <p role="status">Consultando lançamento…</p> : <>
      <dl className="review-list"><div><dt>Tipo</dt><dd>{labels[item.kind] ?? item.kind}</dd></div><div><dt>Valor</dt><dd><Money minor={item.amount_minor} /></dd></div><div><dt>Data civil</dt><dd>{civilLabel(item.effective_on)}</dd></div><div><dt>Descrição</dt><dd>{item.description || 'Sem descrição'}</dd></div><div><dt>Origem</dt><dd>{item.origin === 'manual' ? 'Manual' : item.origin === 'import' ? 'Importado' : 'Sistema'}</dd></div><div><dt>Categoria</dt><dd>{categoryLabel(item)}{item.category_archived_at ? ' · Arquivada' : ''}</dd></div></dl>
      <section><h3>Impacto por conta</h3><ul className="ledger-lines">{item.lines.filter(l => l.account_kind === 'asset').map(l => <li key={l.id}><span>{l.account_name}{l.archived_at ? ' · Arquivada' : ''}</span><Money minor={l.amount_minor} /></li>)}</ul></section>
      <details className="ledger-audit"><summary>Registro contábil completo</summary><ul className="ledger-lines">{item.lines.map(l => <li key={l.id}><span>{l.account_name} · {l.account_kind}</span><Money minor={l.amount_minor} /></li>)}</ul><p className="receipt-id">Lançamento: {item.id}</p><p className="receipt-id">Autor: {item.created_by}</p><p>Registrado em {new Date(item.created_at).toLocaleString('pt-BR')}</p></details>
      {item.corrections.map(c => <section className="ledger-audit" key={c.id}><h3>Correção auditável</h3><p>{c.reason}</p><p>Registrada em {new Date(c.created_at).toLocaleString('pt-BR')} · Autor {c.created_by}</p><div className="ledger-actions"><Link to={`/app/movimentacoes/${c.original_entry_id}`}>Original</Link><Link to={`/app/movimentacoes/${c.reversal_entry_id}`}>Lançamento desfeito</Link>{c.replacement_entry_id && <Link to={`/app/movimentacoes/${c.replacement_entry_id}`}>Substituto</Link>}</div></section>)}
      {['opening', 'income', 'expense', 'transfer'].includes(item.kind) && item.lines.length === 2 && item.effective_on <= snapshot.as_of && !item.corrections.some(c => c.original_entry_id === item.id) && <button id="correct-movement" className="button secondary" onClick={() => setCorrecting(true)}>Corrigir registro</button>}
      {item.classifiable && <><button id="classify-movement" className="button secondary" onClick={() => { setClassifying(true); setCat(item.category_id ?? ''); setReason(''); setInputError(''); }}>Alterar categoria</button><ClassificationHistory key={`${item.id}:${item.revision}`} rpc={rpc} space={snapshot.space_id} item={item} /></>}
      {item.kind.startsWith('card_') && <p>Para cartões cadastrados, faturas, categorias e correções ficam em <Link to="/app/cartoes">Cartões</Link>. Registros antigos sem vínculo permanecem somente leitura; não criamos faturas automaticamente para eles.</p>}
    </>}
    {item && correcting && <CorrectMovement rpc={rpc} snapshot={snapshot} item={item} signOut={signOut} after={reloadAfter} close={() => { setCorrecting(false); setItem(null); setError(false); setVersion(v => v + 1); }} />}
    {item && classifying && <OperationDialog title="Alterar categoria" rpc={rpc} space={snapshot.space_id} method="classify_personal_movement" operation="movement_classify" signOut={signOut} after={reloadAfter} close={() => { setClassifying(false); setItem(null); setError(false); setVersion(v => v + 1); }} restoreFocus={() => (document.getElementById('classify-movement') ?? document.querySelector<HTMLElement>('[data-detail-heading]'))?.focus()}
      form={review => <form className="access-form" noValidate onSubmit={e => { e.preventDefault(); const clean = reason.replace(/^ +| +$/g, ''); if ([...clean].length < 1 || [...clean].length > 300 || cat === (item.category_id ?? '')) { setInputError('Escolha uma categoria diferente e informe um motivo de 1 a 300 caracteres.'); document.getElementById('classification-reason')?.focus(); return; } review({ p_entry_id: item.id, p_category_id: cat || null, p_expected_revision: item.revision, p_reason: clean }); }}>
        <p>Atual: {categoryLabel(item)} · revisão {item.revision}.</p><label>Nova categoria<select value={cat} onChange={e => setCat(e.target.value)}><option value="">Não classificado</option>{catalog.items.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{catalog.error && <p role="alert">Categorias indisponíveis. <button type="button" className="text-button" onClick={catalog.reload}>Atualizar categorias</button></p>}{catalog.next_cursor && <button type="button" className="text-button" disabled={catalog.loading} onClick={catalog.more}>Carregar mais categorias</button>}
        <label htmlFor="classification-reason">Motivo da alteração</label><textarea id="classification-reason" value={reason} onChange={e => setReason(e.target.value)} aria-invalid={!!inputError} aria-describedby={inputError ? 'classification-error' : undefined} autoComplete="off" />{inputError && <p id="classification-error" role="alert" className="form-error">{inputError}</p>}<button className="button primary">Revisar alteração</button></form>}
      review={r => <><dl className="review-list"><div><dt>Nova categoria</dt><dd>{catalog.items.find(c => c.id === r.p_category_id)?.name ?? 'Não classificado'}</dd></div><div><dt>Revisão esperada</dt><dd>{String(r.p_expected_revision)}</dd></div><div><dt>Motivo</dt><dd>{String(r.p_reason)}</dd></div></dl><p>Valores, contas, data e saldo permanecem iguais. A mudança fica na trilha.</p></>} />}
  </Dialog.Content></Dialog.Portal></Dialog.Root>;
}
