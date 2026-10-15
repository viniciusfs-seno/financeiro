import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LayoutDashboard, List, LogOut, Moon, RefreshCw, Settings2, ShieldCheck, Sun, Wallet, Waves } from 'lucide-react';
import { usePreferences } from '../components/preferences';
import { civilLabel, formatMinor } from '../lib/money';
import type { AccountSnapshot } from './contracts';
import { NewAccount } from '../features/accounts/NewAccount';
import type { AccountReceipt, AccountRequest } from '../features/accounts/contracts';

const destinations = [
  { to: '/app', label: 'Panorama', icon: LayoutDashboard },
  { to: '/app/movimentacoes', label: 'Movimentações', icon: List },
  { to: '/app/contas', label: 'Contas', icon: Wallet },
  { to: '/app/ajustes', label: 'Ajustes', icon: Settings2 },
];
export function PersonalSpace({ snapshot, signOut, refresh, submitAccount, refreshAccounts }: {
  snapshot: AccountSnapshot; signOut: () => void; refresh: () => void;
  submitAccount: (request: AccountRequest, signal: AbortSignal) => Promise<AccountReceipt>;
  refreshAccounts: () => Promise<AccountSnapshot>;
}) {
  const { hidden, setHidden, theme, setTheme } = usePreferences();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const newAccount = pathname === '/app/contas/nova';
  const title = destinations.find(d => d.to === (newAccount ? '/app/contas' : pathname))?.label;
  const previous = useRef(pathname);
  useEffect(() => {
    // Composer unmount owns focus restoration, including browser back/deep links.
    if (previous.current !== pathname && !newAccount && previous.current !== '/app/contas/nova') document.getElementById('page-title')?.focus();
    previous.current = pathname;
  }, [pathname, newAccount]);
  const navigation = (name: string) => <nav aria-label={name}>{destinations.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/app'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={20} aria-hidden="true" /><span>{label}</span></NavLink>)}</nav>;
  const amount = (value: string) => hidden ? <span aria-label="Valor oculto">••••••</span> : formatMinor(value);
  return <div className="app-shell connected-shell"><a href="#main-content" className="skip-link">Pular para o conteúdo</a>
    <aside className="sidebar"><Link className="brand" to="/app"><span className="brand-symbol"><Waves aria-hidden="true" /></span>financeiro<span className="brand-dot">.</span></Link><p className="brand-caption">Seu dinheiro, no seu ritmo.</p><div className="sidebar-nav">{navigation('Navegação principal')}</div><div className="sidebar-note"><ShieldCheck aria-hidden="true" /><p>Seu espaço.<br /><strong>Um começo consistente.</strong></p><span className="tiny-label">PRIMEIRO USO · S1-B</span></div><div className="sidebar-footer">Supabase local · dados fictícios</div></aside>
    <div className="workspace"><div className="demo-banner"><ShieldCheck size={16} aria-hidden="true" /><span><strong>Desenvolvimento local</strong> — registros fictícios persistidos somente no banco descartável</span></div><header className="topbar"><div className="space-label"><span className="space-avatar" aria-hidden="true">M</span><span>{snapshot.space_name}<span className="space-subtitle">Espaço pessoal · BRL</span></span></div><div className="topbar-actions"><button className="icon-button" aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'} aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? <EyeOff size={20} /> : <Eye size={20} />}</button><button className="icon-button" aria-label={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}</button><button className="icon-button" aria-label="Sair desta sessão" onClick={signOut}><LogOut size={20} /></button></div></header>
      <main id="main-content" className="main-content" tabIndex={-1}>
        <div className="personal-heading"><div><span className="eyebrow">SEU ESPAÇO PESSOAL</span><h1 id="page-title" tabIndex={-1}>{title ?? 'Este caminho ainda não existe'}</h1><p>Um ponto de partida para cuidar do que importa.</p></div><button className="button secondary" onClick={refresh}><RefreshCw size={16} aria-hidden="true" />Atualizar saldos</button></div>
        {pathname === '/app' && <><section className="personal-balance"><div><span>SALDO DAS CONTAS MANUAIS</span><strong data-testid="personal-total">{amount(snapshot.total_balance_minor)}</strong><p>Realizado até {civilLabel(snapshot.as_of)} · {snapshot.timezone}</p></div><div className="balance-illustration" aria-hidden="true"><Waves size={64} /></div></section><div className="personal-grid"><section className="panel personal-panel"><span className="soft-icon"><ShieldCheck aria-hidden="true" /></span><h2>Seu primeiro passo está registrado.</h2>{snapshot.opening ? <><p>Abertura de <strong>{amount(snapshot.opening.amount_minor)}</strong> em {civilLabel(snapshot.opening.effective_on)}.</p><p>Esse valor é patrimônio de abertura e não conta como receita.</p><details><summary>Comprovante contábil</summary><p className="receipt-id">Lançamento: {snapshot.opening.id}</p></details></> : <p>Conta criada com saldo inicial zero. Nenhum lançamento de abertura foi necessário.</p>}<Link className="button secondary" to="/app/contas">Ver minhas contas</Link></section><section className="panel personal-panel"><span className="eyebrow">O QUE VEM DEPOIS</span><h2>Comece com uma base tranquila.</h2><p>Receitas, despesas, transferências e categorias serão conectadas na S1-C. Por enquanto, você pode conhecer o fluxo com uma amostra separada.</p><Link className="button secondary" to="/demo">Explorar demonstração ↗</Link></section></div></>}
        {(pathname === '/app/contas' || newAccount) && <><div className="account-toolbar"><p className="account-scope">Saldos até {civilLabel(snapshot.as_of)}, no fuso {snapshot.timezone}. O total inclui contas arquivadas. Contas técnicas não aparecem como dinheiro disponível.</p><Link id="add-account" className="button primary" to="/app/contas/nova">Adicionar conta manual</Link></div><div className="personal-accounts">{snapshot.accounts.map(account => <article className="panel personal-panel" key={account.id} data-account-id={account.id}><span className="soft-icon"><Wallet aria-hidden="true" /></span><h2>{account.name}</h2><p>Conta manual · {account.currency}{account.archived_at ? ' · Arquivada' : ''}</p><strong className="account-amount">{amount(account.balance_minor)}</strong><details><summary>Identificação da conta</summary><p className="receipt-id">{account.id}</p></details></article>)}</div></>}
        {pathname === '/app/ajustes' && <div className="personal-grid"><section className="panel personal-panel"><h2>Seu jeito de visualizar</h2><p>Preferências ficam na memória e são reiniciadas ao recarregar.</p><button className="button secondary" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>Usar tema {theme === 'light' ? 'escuro' : 'claro'}</button><button className="button secondary" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? 'Mostrar valores' : 'Ocultar valores'}</button></section><section className="panel personal-panel"><h2>Sessão e ambiente</h2><p>Somente a sessão Auth fica no sessionStorage desta aba. Nenhum saldo, rascunho ou senha é salvo pelo app no navegador.</p><p>Use somente dados fictícios. Este ambiente não conecta bancos nem projetos hospedados.</p><button className="button secondary" onClick={signOut}>Sair desta sessão</button></section></div>}
        {pathname === '/app/movimentacoes' && <section className="panel personal-panel"><h2>Movimentações conectadas chegam na S1-C</h2><p>A consulta completa de movimentações ainda não foi implementada. O comprovante de abertura está no Panorama.</p><Link className="button secondary" to="/demo/movimentacoes">Ver amostra de movimentações ↗</Link></section>}
        {!title && <section className="panel personal-panel"><p>Novos lançamentos conectados ainda não estão disponíveis nesta etapa.</p><Link className="button primary" to="/app">Voltar ao Panorama</Link></section>}
      </main><footer className="workspace-footer"><span>Um passo de cada vez.</span><Link to="/demo">Demonstração separada ↗</Link></footer>
    </div><div className="bottom-navigation">{navigation('Navegação no celular')}</div>
    {newAccount && <NewAccount snapshot={snapshot} submit={submitAccount} refresh={refreshAccounts} signOut={signOut}
      close={() => navigate('/app/contas')}
      checkAccounts={() => { navigate('/app/contas'); refresh(); }}
      restoreFocus={() => (document.getElementById('add-account') ?? document.getElementById('page-title'))?.focus()} />}
  </div>;
}
