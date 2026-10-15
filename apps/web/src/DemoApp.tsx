import { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChartNoAxesColumnIncreasing, Eye, EyeOff, FlaskConical, LayoutDashboard, List, Moon, Plus, Settings2, Sun, Wallet, Waves } from 'lucide-react';
import { getDemoSnapshot, type MovementView } from './data/demo';
import { PreferencesProvider, usePreferences } from './components/preferences';
import { StatePanel } from './components/ui';
import { DetailDialog } from './components/DetailDialog';
import { NewEntry } from './features/NewEntry';
import { Panorama } from './pages/Panorama';
import { Movements } from './pages/Movements';
import { Accounts } from './pages/Accounts';
import { Settings } from './pages/Settings';

const destinations = [
  { to: '/demo', label: 'Panorama', icon: LayoutDashboard },
  { to: '/demo/movimentacoes', label: 'Movimentações', icon: List },
  { to: '/demo/contas', label: 'Contas', icon: Wallet },
  { to: '/demo/ajustes', label: 'Ajustes', icon: Settings2 },
];
const snapshot = getDemoSnapshot();
function Shell() {
  const { theme, setTheme, hidden, setHidden, scenario, setScenario } = usePreferences();
  const location = useLocation(), navigate = useNavigate();
  const [selected, setSelected] = useState<MovementView | null>(null);
  const composing = location.pathname === '/demo/novo-lancamento';
  const returnTo = destinations.some(d => d.to === location.state?.returnTo) ? location.state.returnTo as string : '/demo';
  const path = composing ? returnTo : location.pathname;
  const previousPath = useRef(path);
  useEffect(() => {
    if (previousPath.current !== path) document.getElementById('page-title')?.focus();
    previousPath.current = path;
  }, [path]);
  function openEntry() { navigate('/demo/novo-lancamento', { state: { returnTo: path } }); }
  function closeEntry() { if (location.state?.returnTo) navigate(-1); else navigate('/demo', { replace: true }); }
  const navigation = (label: string) => <nav aria-label={label}>{destinations.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/demo'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={20} aria-hidden="true" /><span>{label}</span></NavLink>)}</nav>;
  return <div className="app-shell"><a href="#main-content" className="skip-link" tabIndex={0}>Pular para o conteúdo</a>
    <aside className="sidebar"><NavLink className="brand" to="/demo" aria-label="Financeiro, panorama"><span className="brand-symbol"><Waves size={27} aria-hidden="true" /></span><span>financeiro<span className="brand-dot">.</span></span></NavLink><p className="brand-caption">Seu dinheiro, no seu ritmo.</p>
      <div className="sidebar-nav">{navigation('Navegação principal')}</div>
      <div className="sidebar-note"><span className="soft-icon"><ChartNoAxesColumnIncreasing size={22} aria-hidden="true" /></span><p>Clareza para hoje.<br /><strong>Um passo de cada vez.</strong></p><span className="tiny-label">FUNDAÇÃO VISUAL · S1-A</span></div>
      <div className="sidebar-footer"><span className="status-dot" /> Ambiente de demonstração</div>
    </aside>
    <div className="workspace"><div className="demo-banner"><FlaskConical size={15} aria-hidden="true" /><span><strong>Demonstração</strong> — dados fictícios, sem gravação</span></div>
      <header className="topbar"><div className="space-label"><span className="space-avatar" aria-hidden="true">M</span><span>Meu espaço<span className="space-subtitle">Amostra pessoal</span></span></div><div className="topbar-actions"><button className="icon-button" aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'} aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? <EyeOff size={20} /> : <Eye size={20} />}</button><button className="icon-button" aria-label={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}</button><span className="topbar-divider" /><button id="new-entry-button" className="button primary new-entry" onClick={openEntry}><Plus size={19} aria-hidden="true" /><span>Novo lançamento</span></button></div></header>
      <main id="main-content" className="main-content" tabIndex={-1}>
        <Routes location={path}>
          <Route path="/" element={<Navigate to="/demo" replace />} />
          <Route path="/demo" element={scenario === 'ready' ? <Panorama snapshot={snapshot} onSelect={setSelected} onNew={openEntry} /> : <><div className="state-page-heading"><h1 id="page-title" tabIndex={-1}>Panorama</h1><p>Explorando os estados da demonstração.</p></div><StatePanel state={scenario} /></>} />
          <Route path="/demo/movimentacoes" element={scenario === 'ready' ? <Movements movements={snapshot.movements} onSelect={setSelected} /> : <><h1 id="page-title" tabIndex={-1}>Movimentações</h1><StatePanel state={scenario} /></>} />
          <Route path="/demo/contas" element={scenario === 'ready' ? <Accounts snapshot={snapshot} /> : <><h1 id="page-title" tabIndex={-1}>Contas</h1><StatePanel state={scenario} /></>} />
          <Route path="/demo/ajustes" element={<Settings />} />
          <Route path="*" element={<section className="panel state-panel"><h1 id="page-title" tabIndex={-1}>Este caminho ainda não existe</h1><p>Volte ao seu espaço de demonstração.</p><NavLink className="button primary" to="/demo">Ir para o Panorama <ArrowUpRight size={17} aria-hidden="true" /></NavLink></section>} />
        </Routes>
      </main><footer className="workspace-footer"><span>Feito para cuidar do que importa.</span><span>Financeiro · experiência demonstrativa</span></footer>
    </div>
    <div className="bottom-navigation">{navigation('Navegação no celular')}</div>
    <DetailDialog movement={selected} close={() => setSelected(null)} />
    {composing && <NewEntry accounts={scenario === 'empty' ? [] : snapshot.accounts} close={closeEntry} restore={() => { setScenario('ready'); closeEntry(); }} />}
  </div>;
}
export function DemoApp() { return <PreferencesProvider><Shell /></PreferencesProvider>; }
