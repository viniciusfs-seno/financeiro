import { Sun, Moon, Eye, EyeOff, Monitor, FlaskConical, ShieldCheck, Globe } from 'lucide-react';
import { usePreferences, type DemoState } from '../components/preferences';
import { PageHeader } from '../components/ui';

export function Settings() {
  const { theme, setTheme, hidden, setHidden, scenario, setScenario } = usePreferences();
  return <><PageHeader title="Ajustes" subtitle="Deixe este espaço confortável para você." />
    <div className="settings-layout"><div className="settings-sections">
      <section className="panel settings-panel"><div className="section-heading"><h2><Monitor size={19} aria-hidden="true" /> Do seu jeito</h2></div>
        <div className="setting-item"><div><h3>Aparência</h3><p>O mesmo cuidado, no claro e no escuro.</p></div><div className="segmented" role="group" aria-label="Tema"><button aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={17} aria-hidden="true" /> Claro</button><button aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={17} aria-hidden="true" /> Escuro</button></div></div>
        <div className="setting-item"><div><h3>Privacidade visual</h3><p>Oculte os valores em todas as telas.</p></div><button className="button secondary" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}{hidden ? 'Mostrar valores' : 'Ocultar valores'}</button></div>
      </section>
      <section className="panel settings-panel"><div className="section-heading"><h2><FlaskConical size={19} aria-hidden="true" /> Explore a demonstração</h2></div>
        <label className="scenario-label" htmlFor="scenario">Como o espaço se apresenta</label><p className="small-muted">Conheça os estados da interface. Nenhuma conexão ou gravação será feita.</p>
        <select id="scenario" value={scenario} onChange={e => setScenario(e.target.value as DemoState)}><option value="ready">Amostra com dados</option><option value="loading">Carregamento demonstrativo</option><option value="empty">Espaço vazio</option><option value="error">Erro simulado</option></select>
        <p className="setting-help" role="status">{scenario === 'ready' ? 'A amostra está pronta para explorar.' : 'Cenário selecionado. Abra Panorama, Movimentações ou Contas para conhecer esse estado.'}</p>
      </section>
      <section className="panel settings-panel reference-panel"><h2><Globe size={19} aria-hidden="true" /> Referência da amostra</h2><dl><div><dt>Idioma e moeda</dt><dd>Português do Brasil · BRL</dd></div><div><dt>Data e fuso de referência</dt><dd>14/10/2026 · America/Sao_Paulo</dd></div></dl><p className="small-muted">Data fixa de demonstração. Não representa um espaço autenticado.</p></section>
    </div><aside className="privacy-note"><ShieldCheck size={28} aria-hidden="true" /><h2>À vontade para experimentar.</h2><p>Não há conta de usuário, conexão bancária ou envio de dados. As interações ficam apenas na memória desta página.</p><p>Recarregar restaura a amostra e os ajustes. Ocultar valores protege a apresentação, não substitui a segurança do dispositivo.</p></aside></div>
  </>;
}
