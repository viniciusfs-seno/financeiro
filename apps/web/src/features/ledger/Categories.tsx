import { useState } from 'react';
import { labels, readCategories, type Category, type Rpc } from './contracts';
import { usePage } from './usePage';
import { OperationDialog } from './OperationDialog';

export function Categories({ rpc, space, signOut }: { rpc: Rpc; space: string; signOut: () => void }) {
  const [archived, setArchived] = useState(false), [modal, setModal] = useState<'create' | Category | null>(null);
  const [kind, setKind] = useState('expense'), [name, setName] = useState(''), [error, setError] = useState('');
  const page = usePage(rpc, 'list_personal_categories', { p_include_archived: archived, p_limit: 30 }, space, readCategories);
  const target = modal && modal !== 'create' ? modal : null;
  return <section className="panel personal-panel"><div className="ledger-section-heading"><div><span className="eyebrow">ORGANIZAÇÃO SEM MUDAR SALDOS</span><h2>Categorias</h2><p>Classificam receitas e despesas. Arquivar preserva o histórico; nomes arquivados continuam reservados.</p></div><button id="add-category" className="button primary" onClick={() => { setModal('create'); setName(''); setError(''); }}>Adicionar categoria</button></div>
    <label className="ledger-check"><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} />Incluir arquivadas</label>
    {page.loading && <p role="status">Consultando categorias…</p>}{page.error && <p role="alert">Categorias indisponíveis. <button className="text-button" onClick={page.reload}>Tentar novamente</button></p>}
    {!page.loading && !page.error && page.items.length === 0 && <p>Você pode começar sem categorias e criar as que fizerem sentido para você.</p>}
    <ul className="ledger-categories">{page.items.map(c => <li key={c.id}><div><strong>{c.name}</strong><span>{labels[c.kind]}{c.archived_at ? ' · Arquivada' : ''}</span></div>{!c.archived_at && <button id={`archive-${c.id}`} className="button secondary" onClick={() => setModal(c)} aria-label={`Arquivar ${c.name}`}>Arquivar</button>}</li>)}</ul>
    {page.next_cursor && <button className="button secondary" disabled={page.loading} onClick={page.more}>Carregar mais categorias</button>}
    {modal && <OperationDialog title={target ? 'Arquivar categoria' : 'Adicionar categoria'} rpc={rpc} space={space} method={target ? 'archive_personal_category' : 'create_personal_category'} operation={target ? 'category_archive' : 'category_create'} signOut={signOut}
      close={() => { setModal(null); page.reload(); }} restoreFocus={() => (document.getElementById(target ? `archive-${target.id}` : 'add-category') ?? document.getElementById('add-category'))?.focus()}
      form={review => target ? <><p>“{target.name}” continuará no histórico e não receberá novas atribuições. O saldo não muda.</p><button className="button primary" onClick={() => review({ p_category_id: target.id })}>Revisar arquivamento</button></> : <form className="access-form" noValidate onSubmit={e => { e.preventDefault(); const clean = name.replace(/^ +| +$/g, ''); if ([...clean].length < 1 || [...clean].length > 100) { setError('Use de 1 a 100 caracteres.'); document.getElementById('category-name')?.focus(); return; } review({ p_kind: kind, p_name: clean }); }}>
        <label>Tipo da categoria<select value={kind} onChange={e => setKind(e.target.value)}><option value="expense">Despesa</option><option value="income">Receita</option></select></label><label htmlFor="category-name">Nome da categoria</label><input id="category-name" value={name} onChange={e => setName(e.target.value)} autoComplete="off" aria-invalid={!!error} aria-describedby={error ? 'category-error' : undefined} />{error && <p id="category-error" className="form-error" role="alert">{error}</p>}
        <p className="onboarding-note">Sugestões opcionais: {kind === 'expense' ? 'Alimentação, Moradia, Transporte, Saúde, Educação, Lazer' : 'Salário, Trabalho autônomo, Outras receitas'}. Nenhuma é criada automaticamente.</p><button className="button primary">Revisar categoria</button>
      </form>}
      review={r => <dl className="review-list"><div><dt>Ação</dt><dd>{target ? 'Arquivar' : 'Criar'}</dd></div><div><dt>Categoria</dt><dd>{target?.name ?? String(r.p_name)}</dd></div><div><dt>Tipo</dt><dd>{labels[target?.kind ?? String(r.p_kind)]}</dd></div></dl>} />}
  </section>;
}
