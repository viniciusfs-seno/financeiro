import { useState } from 'react';
import { labels, readCategories, record, type Category, type Params, type Rpc } from './contracts';
import { usePage } from './usePage';
import { OperationDialog } from './OperationDialog';

export function Categories({ rpc, space, signOut }: { rpc: Rpc; space: string; signOut: () => void }) {
  const [archived, setArchived] = useState(false), [modal, setModal] = useState<'create' | Category | null>(null);
  const [kind, setKind] = useState('expense'), [name, setName] = useState(''), [error, setError] = useState('');
  const page = usePage(rpc, 'list_personal_categories', { p_include_archived: archived, p_limit: 30 }, space, readCategories);
  const target = modal && modal !== 'create' ? modal : null;
  const [editing, setEditing] = useState<Category | null>(null), [newName, setNewName] = useState(''), [busy, setBusy] = useState(false), [status, setStatus] = useState('');
  // Rename, restore and suggestions are idempotent, so they run directly; the list is the confirmation.
  async function act(method: string, params: Params, done: (result: Params) => string) {
    setBusy(true); setStatus('');
    try { setStatus(done(record(await rpc(method, params, AbortSignal.timeout(15000))))); setEditing(null); page.reload(); }
    catch (e) { setStatus((e as { details?: string })?.details === 'CATEGORY_EXISTS' ? 'Já existe uma categoria desse tipo com esse nome.' : 'Não foi possível concluir. Confira a lista e tente de novo.'); }
    finally { setBusy(false); }
  }
  function rename(e: React.FormEvent) {
    e.preventDefault(); const clean = newName.replace(/^ +| +$/g, '');
    if (!editing || [...clean].length < 1 || [...clean].length > 100) { setStatus('Use de 1 a 100 caracteres.'); return; }
    void act('rename_personal_category', { p_category_id: editing.id, p_name: clean }, () => `Categoria renomeada para “${clean}”.`);
  }
  return <section className="panel personal-panel"><div className="ledger-section-heading"><div><span className="eyebrow">ORGANIZAÇÃO SEM MUDAR SALDOS</span><h2>Categorias</h2><p>Classificam receitas e despesas. Você pode renomear, arquivar e reativar quando quiser; lançamentos antigos passam a mostrar o nome atual.</p></div><div className="ledger-actions"><button id="add-category" className="button primary" onClick={() => { setModal('create'); setName(''); setError(''); }}>Adicionar categoria</button><button className="button secondary" disabled={busy} onClick={() => void act('add_suggested_categories', {}, r => Array.isArray(r.created) && r.created.length ? `Adicionadas: ${r.created.join(', ')}.` : 'Você já tem todas as categorias sugeridas.')}>Adicionar sugeridas</button></div></div>
    <label className="ledger-check"><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} />Incluir arquivadas</label>
    {page.loading && <p role="status">Consultando categorias…</p>}{page.error && <p role="alert">Categorias indisponíveis. <button className="text-button" onClick={page.reload}>Tentar novamente</button></p>}
    {status && <p role="status">{status}</p>}{!page.loading && !page.error && page.items.length === 0 && <p>Nenhuma categoria ainda. Use “Adicionar sugeridas” para começar com uma lista pronta, que você pode editar.</p>}
    <ul className="ledger-categories">{page.items.map(c => <li key={c.id}>{editing?.id === c.id
      ? <form className="ledger-actions" onSubmit={rename}><label>Novo nome para “{c.name}”<input value={newName} maxLength={100} autoFocus onChange={e => setNewName(e.target.value)} autoComplete="off" /></label><button className="button primary" disabled={busy}>Salvar</button><button type="button" className="text-button" onClick={() => setEditing(null)}>Cancelar</button></form>
      : <><div><strong>{c.name}</strong><span>{labels[c.kind]}{c.archived_at ? ' · Arquivada' : ''}</span></div><div className="ledger-actions">{c.archived_at
        ? <button className="button secondary" disabled={busy} onClick={() => void act('restore_personal_category', { p_category_id: c.id }, () => `“${c.name}” reativada.`)} aria-label={`Reativar ${c.name}`}>Reativar</button>
        : <><button className="button secondary" disabled={busy} onClick={() => { setEditing(c); setNewName(c.name); setStatus(''); }} aria-label={`Renomear ${c.name}`}>Renomear</button><button id={`archive-${c.id}`} className="button secondary" onClick={() => setModal(c)} aria-label={`Arquivar ${c.name}`}>Arquivar</button></>}</div></>}</li>)}</ul>
    {page.next_cursor && <button className="button secondary" disabled={page.loading} onClick={page.more}>Carregar mais categorias</button>}
    {modal && <OperationDialog title={target ? 'Arquivar categoria' : 'Adicionar categoria'} rpc={rpc} space={space} method={target ? 'archive_personal_category' : 'create_personal_category'} operation={target ? 'category_archive' : 'category_create'} signOut={signOut}
      close={() => { setModal(null); page.reload(); }} restoreFocus={() => (document.getElementById(target ? `archive-${target.id}` : 'add-category') ?? document.getElementById('add-category'))?.focus()}
      form={review => target ? <><p>“{target.name}” continuará no histórico e não receberá novos lançamentos. Você pode reativá-la depois. O saldo não muda.</p><button className="button primary" onClick={() => review({ p_category_id: target.id })}>Revisar arquivamento</button></> : <form className="access-form" noValidate onSubmit={e => { e.preventDefault(); const clean = name.replace(/^ +| +$/g, ''); if ([...clean].length < 1 || [...clean].length > 100) { setError('Use de 1 a 100 caracteres.'); document.getElementById('category-name')?.focus(); return; } review({ p_kind: kind, p_name: clean }); }}>
        <label>Tipo da categoria<select value={kind} onChange={e => setKind(e.target.value)}><option value="expense">Despesa</option><option value="income">Receita</option></select></label><label htmlFor="category-name">Nome da categoria</label><input id="category-name" value={name} onChange={e => setName(e.target.value)} autoComplete="off" aria-invalid={!!error} aria-describedby={error ? 'category-error' : undefined} />{error && <p id="category-error" className="form-error" role="alert">{error}</p>}
        <button className="button primary">Revisar categoria</button>
      </form>}
      review={r => <dl className="review-list"><div><dt>Ação</dt><dd>{target ? 'Arquivar' : 'Criar'}</dd></div><div><dt>Categoria</dt><dd>{target?.name ?? String(r.p_name)}</dd></div><div><dt>Tipo</dt><dd>{labels[target?.kind ?? String(r.p_kind)]}</dd></div></dl>} />}
  </section>;
}
