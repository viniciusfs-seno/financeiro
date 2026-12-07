import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowDownUp, ArrowUpRight, CalendarDays, CreditCard, Ellipsis, Eye, EyeOff, FileInput, LayoutDashboard, LogOut, Moon, Plus, ReceiptText, RefreshCw, Repeat2, Settings2, ShieldCheck, Sun, Tags, Target, Wallet, Waves } from 'lucide-react';
import { usePreferences } from '../components/preferences';
import { civilLabel, formatMinor } from '../lib/money';
import type { AccountSnapshot } from './contracts';
import { NewAccount } from '../features/accounts/NewAccount';
import type { AccountReceipt, AccountRequest } from '../features/accounts/contracts';
import { NewMovement } from '../features/ledger/NewMovement';
import { History } from '../features/ledger/History';
import { Categories } from '../features/ledger/Categories';
import { Dashboard } from '../features/ledger/Dashboard';
import { Cards } from '../features/cards/Cards';
import { envelope, movement, type Rpc } from '../features/ledger/contracts';
import { Imports } from '../features/imports/Imports';
import { ImportRules } from '../features/imports/Rules';
import { Recurrences } from '../features/recurrences/Recurrences';
import { RecurrenceOperationHost,useRecurrenceOperations } from '../features/recurrences/OperationHost';
import { QuickActions } from '../features/recurrences/QuickActions';
import type { OriginReader } from '../features/recurrences/origins';
import { ReminderPreferences } from '../features/central/Reminders';
import {ExperienceSettings} from '../features/experience/Experience';
import {hasProtectedOperation, useProtectedOperations} from '../pwa/protection';
import {Privacy,type PrivacyAccess} from '../features/privacy/Privacy';
import {MuseIntegration} from '../features/integrations/MuseIntegration';
import {PayablesHub,PayablesTabs} from '../features/central/PayablesHub';
import {QuickEntry} from '../features/ledger/QuickEntry';
import {Habits} from '../features/experience/Habits';
import type {Area} from '../features/experience/contracts';
import type {Params} from '../features/ledger/contracts';
const Planning=lazy(()=>import('../features/planning/Planning').then(m=>({default:m.Planning})));
const Payables=lazy(()=>import('../features/central/Payables').then(m=>({default:m.Payables})));

const destinations: { to: string; label: string; icon: typeof LayoutDashboard; area?: Area }[] = [
  { to: '/app', label: 'Início', icon: LayoutDashboard },
  { to: '/app/movimentacoes', label: 'Lançamentos', icon: ArrowDownUp },
  { to: '/app/vencimentos', label: 'Contas a pagar', icon: CalendarDays, area: 'payables' },
  { to: '/app/contas', label: 'Contas', icon: Wallet, area: 'accounts' },
  { to: '/app/cartoes', label: 'Cartões', icon: CreditCard, area: 'cards' },
  { to: '/app/planejamento', label: 'Planejamento', icon: Target, area: 'planning' },
  { to: '/app/ajustes', label: 'Ajustes', icon: Settings2 },
];
// Reached from "Contas a pagar", not from the menu.
const payableLists = [
  { to: '/app/recorrencias', label: 'Contas de todo mês', icon: Repeat2 },
  { to: '/app/avulsas', label: 'Contas de uma vez', icon: ReceiptText },
];
interface PersonalSpaceProps {
  privacy?:PrivacyAccess;
  rehearsal?:boolean;
  live?:boolean;
  rpc: Rpc; snapshot: AccountSnapshot; signOut: () => void; refresh: () => void;
  submitAccount: (request: AccountRequest, signal: AbortSignal) => Promise<AccountReceipt>;
  refreshAccounts: () => Promise<AccountSnapshot>;
  readOrigins?:OriginReader;
}
export function PersonalSpace(props:PersonalSpaceProps){return <RecurrenceOperationHost key={props.snapshot.space_id} rpc={props.rpc} space={props.snapshot.space_id} signOut={props.signOut}><PersonalSpaceContent {...props}/></RecurrenceOperationHost>;}
function PersonalSpaceContent({ rpc, snapshot, signOut, refresh:refreshContext, submitAccount, refreshAccounts,readOrigins,privacy,rehearsal,live }:PersonalSpaceProps) {
  const operations=useRecurrenceOperations();
  const protectedOperation=useProtectedOperations();
  // A context refresh unmounts PersonalSpace. Never discard a submitted M2
  // request while its outcome is unknown; use the existing non-unmounting read.
  function refresh(){if(operations.pending||hasProtectedOperation())return;refreshContext();}
  const { hidden, setHidden, theme, setTheme, experience } = usePreferences();
  const [quick, setQuick] = useState<Params | null>(null);
  // Hidden areas leave the menu only; their pages still open by address.
  const menu = destinations.filter(d => !d.area || !experience.hidden_areas.includes(d.area));
  const { pathname } = useLocation(); const navigate = useNavigate();
  const newAccount = pathname === '/app/contas/nova', newMovement = pathname === '/app/novo-lancamento';
  const detailId = pathname.startsWith('/app/movimentacoes/') ? pathname.split('/')[3] : undefined;
  const importing = pathname === '/app/importacoes';
  const screen = newAccount ? '/app/contas' : newMovement || detailId || importing ? '/app/movimentacoes' : pathname.startsWith('/app/ajustes/') ? '/app/ajustes' : pathname.startsWith('/app/recorrencias/')?'/app/recorrencias':pathname;
  const destination = [...destinations, ...payableLists].find(d => d.to === screen);
  const active = payableLists.some(d => d.to === screen) ? '/app/vencimentos' : screen;
  const title = destination?.label;
  const SectionIcon = destination?.icon;
  const previous = useRef(pathname);
  const moreAreas = useRef<HTMLDetailsElement>(null);
  // Focus before paint so navigation cannot interrupt the first field edit (WebKit).
  useLayoutEffect(() => {
    const wasDialog = ['/app/contas/nova', '/app/novo-lancamento'].includes(previous.current) || previous.current.startsWith('/app/movimentacoes/');
    if (previous.current !== pathname) {
      if (moreAreas.current) moreAreas.current.open = false;
      if (!newAccount && !newMovement && !detailId && !wasDialog) document.getElementById('page-title')?.focus();
    }
    previous.current = pathname;
  }, [pathname, newAccount, newMovement, detailId]);
  const navigation = (name: string) => <nav aria-label={name}>{menu.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/app'} className={() => `nav-item ${active === to ? 'active' : ''}`}><Icon size={20} aria-hidden="true" /><span>{label}</span></NavLink>)}</nav>;
  const primaryMobile=[destinations[0],destinations[1],{to:'/app/novo-lancamento',label:'Lançar',icon:Plus},...menu.filter(d=>d.area==='payables')];
  const amount = (value: string) => hidden ? <span aria-label="Valor oculto">••••••</span> : formatMinor(value);
  return <div className="app-shell connected-shell"><a href="#main-content" className="skip-link">Pular para o conteúdo</a>
    <aside className="sidebar"><Link className="brand" to="/app"><span className="brand-symbol"><Waves aria-hidden="true" /></span>Financeiro</Link><div className="sidebar-nav">{navigation('Navegação principal')}</div></aside>
    <div className="workspace"><div className="demo-banner"><ShieldCheck size={16} aria-hidden="true" /><span>{live ? <strong>Piloto privado</strong> : rehearsal ? <><strong>Homologação</strong> — use somente dados fictícios</> : <><strong>Desenvolvimento local</strong> — registros fictícios persistidos somente no banco descartável</>}</span></div>
      <header className="topbar"><div className="space-label"><span className="space-avatar"><Wallet size={16} aria-hidden="true" /></span><span>{snapshot.space_name}<span className="space-subtitle">Espaço pessoal · BRL</span></span></div><div className="topbar-actions"><button className="icon-button" aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'} aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}</button><button className="icon-button" aria-label={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={20} aria-hidden="true" /> : <Sun size={20} aria-hidden="true" />}</button><button className="icon-button" aria-label="Sair desta sessão" onClick={signOut}><LogOut size={20} aria-hidden="true" /></button></div></header>
      <main id="main-content" className="main-content" tabIndex={-1}>
        <div className="personal-heading"><h1 id="page-title" tabIndex={-1}>{SectionIcon && <span className="section-symbol"><SectionIcon size={19} aria-hidden="true" /></span>}{title ?? 'Este caminho ainda não existe'}</h1><div className="ledger-actions"><Link id="new-movement" className="button primary" to="/app/novo-lancamento"><Plus size={16} aria-hidden="true" />Novo lançamento</Link><button className="button secondary" disabled={operations.pending||protectedOperation} onClick={refresh}><RefreshCw size={16} aria-hidden="true" />Atualizar saldos</button></div></div>
        {pathname === '/app' && <><section className="personal-balance" aria-labelledby="personal-balance-title"><div><h2 id="personal-balance-title">Saldo das contas manuais</h2><strong className="money" data-testid="personal-total">{amount(snapshot.total_balance_minor)}</strong><p>Realizado até {civilLabel(snapshot.as_of)} · {snapshot.timezone}</p></div><div className="balance-illustration" aria-hidden="true"><Waves size={64} /></div></section>
          <QuickEntry rpc={rpc} snapshot={snapshot} review={fields => { setQuick(fields); navigate('/app/novo-lancamento'); }} />
          <Habits rpc={rpc} space={snapshot.space_id} />
          <Dashboard rpc={rpc} snapshot={snapshot} />
          <Cards rpc={rpc} snapshot={snapshot} signOut={signOut} afterWrite={refreshAccounts} compact />
          <details className="panel personal-panel"><summary>Seu primeiro passo está registrado.</summary>{snapshot.opening ? <><p>Saldo inicial de <strong>{amount(snapshot.opening.amount_minor)}</strong> em {civilLabel(snapshot.opening.effective_on)}. Patrimônio não é receita.</p><Link className="text-button" to={`/app/movimentacoes/${snapshot.opening.id}`}>Ver saldo inicial e correções</Link></> : <p>Conta criada sem lançamento de abertura, com saldo inicial zero.</p>}<Link className="button secondary" to="/app/contas">Ver minhas contas</Link></details></>}
        {screen === '/app/contas' && <><div className="account-toolbar"><p className="account-scope">Saldos até {civilLabel(snapshot.as_of)}, no fuso {snapshot.timezone}. O total inclui contas arquivadas. Contas técnicas não aparecem como dinheiro disponível.</p><Link id="add-account" className="button primary" to="/app/contas/nova">Adicionar conta manual</Link></div><div className="personal-accounts">{snapshot.accounts.map(account => <article className="panel personal-panel" key={account.id} data-account-id={account.id}><span className="soft-icon"><Wallet aria-hidden="true" /></span><h2>{account.name}</h2><p>Conta manual · {account.currency}{account.archived_at ? ' · Arquivada' : ''}</p><strong className="account-amount">{amount(account.balance_minor)}</strong><details><summary>Identificação da conta</summary><p className="receipt-id">{account.id}</p></details></article>)}</div></>}
        <div hidden={pathname !== '/app/ajustes'}><div className="personal-grid"><ExperienceSettings/><section className="panel personal-panel"><h2>Sessão e ambiente</h2><p>Somente a sessão Auth fica no sessionStorage desta aba. Nenhum saldo, rascunho ou senha é salvo pelo app no navegador.</p><p>Preferências salvas ficam no banco para seu usuário; nenhum payload financeiro é persistido offline.</p><p>{live ? 'Este espaço é pessoal. Saia da sessão ao terminar em um dispositivo compartilhado.' : rehearsal ? 'Use somente dados fictícios no ambiente de homologação.' : 'Use somente dados fictícios. Este ambiente não conecta bancos nem projetos hospedados.'}</p><Link className="button secondary" to="/app/ajustes/categorias">Gerenciar categorias</Link><button className="button secondary" onClick={signOut}>Sair desta sessão</button></section></div></div>
        {privacy&&<Privacy rpc={rpc} access={privacy} space={snapshot.space_id} live={live} hidden={pathname!=='/app/ajustes'}/>}
        {pathname === '/app/ajustes/categorias' && <Categories rpc={rpc} space={snapshot.space_id} signOut={signOut} />}
        {pathname === '/app/vencimentos' && <PayablesHub rpc={rpc} snapshot={snapshot} />}
        {pathname === '/app/avulsas' && <PayablesTabs />}
        {pathname === '/app/avulsas' && <Suspense fallback={<p role="status">Abrindo contas avulsas…</p>}><Payables rpc={rpc} snapshot={snapshot} /></Suspense>}
        {pathname === '/app/planejamento' && <Suspense fallback={<p role="status">Abrindo planejamento…</p>}><Planning rpc={rpc} snapshot={snapshot} /></Suspense>}
        {pathname === '/app/ajustes' && <ReminderPreferences rpc={rpc} space={snapshot.space_id} />}
        {pathname === '/app/ajustes' && <MuseIntegration rpc={rpc} snapshot={snapshot} live={live} />}
        {pathname === '/app/cartoes' && <Cards rpc={rpc} snapshot={snapshot} signOut={signOut} afterWrite={refreshAccounts} />}
        {(screen==='/app/recorrencias'||screen==='/app/vencimentos')&&<Recurrences key={`${snapshot.space_id}:${pathname}`} rpc={rpc} snapshot={snapshot} readOrigins={readOrigins} view={pathname==='/app/vencimentos'?'due':pathname==='/app/recorrencias/calendario'?'calendar':'series'}/>}
        {pathname === '/app/movimentacoes' && <div className="ledger-actions"><Link className="button secondary" to="/app/importacoes"><FileInput size={16} aria-hidden="true" />Importar extrato e consultar lotes</Link><Link className="text-button access-back" to="/app/ajustes/regras"><Tags size={16} aria-hidden="true" />Regras de categorias</Link></div>}
        {importing && <Imports key={snapshot.space_id} rpc={rpc} snapshot={snapshot} afterWrite={refreshAccounts} live={live} />}
        {pathname === '/app/ajustes/regras' && <ImportRules rpc={rpc} space={snapshot.space_id} />}
        {screen === '/app/movimentacoes' && !newMovement && !importing && <History rpc={rpc} snapshot={snapshot} detailId={detailId} closeDetail={() => navigate('/app/movimentacoes')} afterWrite={refreshAccounts} signOut={signOut} />}
        {!title && <section className="panel personal-panel"><p>Este caminho não existe.</p><Link className="button primary" to="/app">Voltar ao Início</Link></section>}
      </main><footer className="workspace-footer"><Link className="access-back" to="/demo">Demonstração separada <ArrowUpRight size={15} aria-hidden="true" /></Link></footer>
    </div>
    <div className="bottom-navigation">
      <nav aria-label="Navegação no celular">
        {primaryMobile.map(({to, label, icon: Icon}) => <NavLink key={to} to={to} end className="nav-item"><Icon size={20} aria-hidden="true"/><span>{label}</span></NavLink>)}
        <details ref={moreAreas} className="mobile-more" onKeyDown={event => {
          if (event.key !== 'Escape' || !event.currentTarget.open) return;
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }}>
          <summary className="nav-item"><Ellipsis size={20} aria-hidden="true"/><span>Mais áreas</span></summary>
          <nav aria-label="Outras áreas no celular">
            {menu.filter(d => !primaryMobile.some(p => p.to === d.to)).map(({to, label, icon: Icon}) =>
              <Link key={to} to={to} aria-current={pathname === to ? 'page' : undefined} onClick={event => {
                if (pathname !== to || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                const details = moreAreas.current;
                if (details) details.open = false;
                document.getElementById('page-title')?.focus();
              }}><Icon size={18} aria-hidden="true"/>{label}</Link>)}
          </nav>
        </details>
      </nav>
    </div>
    <QuickActions rpc={rpc} snapshot={snapshot}/>
    {newAccount && <NewAccount snapshot={snapshot} submit={submitAccount} refresh={refreshAccounts} signOut={signOut} close={() => navigate('/app/contas')} checkAccounts={() => navigate('/app/contas')} restoreFocus={() => (document.getElementById('add-account') ?? document.getElementById('page-title'))?.focus()} />}
    {newMovement && <NewMovement rpc={rpc} snapshot={snapshot} signOut={signOut} initial={quick ?? undefined} close={confirmed => { navigate(quick ? '/app' : '/app/movimentacoes'); setQuick(null); if (!confirmed) refresh(); }} after={async result => {
      const data = envelope(await rpc('get_personal_movement', { p_entry_id: result.entry_id }, AbortSignal.timeout(15000)), snapshot.space_id);
      if (movement(data.item, snapshot.space_id).id !== result.entry_id) throw new Error('Comprovante incompatível'); await refreshAccounts();
    }} />}
  </div>;
}
