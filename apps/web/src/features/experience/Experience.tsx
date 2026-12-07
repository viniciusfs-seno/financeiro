import {createContext, useContext, useEffect, useRef, useState, type ReactNode} from 'react';
import {PreferencesProvider, usePreferences} from '../../components/preferences';
import type {Rpc} from '../ledger/contracts';
import {readExperience, sameExperience, shortcutNames, type ExperiencePreferences, type PreferenceSnapshot, areaNames, type Area} from './contracts';
import {useOperationProtection} from '../../pwa/protection';

interface Persistence {rpc: Rpc; snapshot: PreferenceSnapshot; setSnapshot: (snapshot: PreferenceSnapshot) => void;}
const Context = createContext<Persistence | null>(null);
export function ExperienceBoundary({rpc, user, children, signOut}: {rpc: Rpc; user: string; children: ReactNode; signOut?: () => void}) {
  const [loaded, setLoaded] = useState<{snapshot?: PreferenceSnapshot; error?: boolean}>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const c = new AbortController(); let active = true;
    void rpc('get_personal_experience_preferences', {}, c.signal).then(raw => {const snapshot = readExperience(raw,user); if (active) setLoaded({snapshot});}).catch(() => {if (active) setLoaded({error: true});});
    return () => {active = false; c.abort();};
  }, [rpc, user, attempt]);
  if (!loaded.snapshot || loaded.snapshot.user_id !== user) return <main className="access-page"><h1>Seu jeito de visualizar</h1>{loaded.error ? <><p role="alert">Não foi possível consultar suas preferências. Nenhuma preferência de outra sessão será usada.</p><button className="button primary" onClick={() => {setLoaded({}); setAttempt(v => v + 1);}}>Tentar consultar preferências</button></> : <p role="status">Preparando suas preferências…</p>}{signOut&&<button className="text-button" onClick={signOut}>Sair desta sessão</button>}</main>;
  return <PreferencesProvider initial={loaded.snapshot.preferences}><Context.Provider value={{rpc, snapshot: loaded.snapshot, setSnapshot: snapshot => setLoaded({snapshot})}}>{children}</Context.Provider></PreferencesProvider>;
}

export function ExperienceSettings() {
  const persistence = useContext(Context), {experience, applyExperience} = usePreferences();
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [problem, setProblem] = useState(''), [status, setStatus] = useState('');
  const pending = useRef(false), alive = useRef(true), request = useRef<{request_id: string; expected_revision: string; preferences: ExperiencePreferences} | null>(null);
  useOperationProtection(busy || uncertain);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  const dirty = !!persistence && !sameExperience(experience,persistence.snapshot.preferences);
  function change<K extends keyof ExperiencePreferences>(key: K, value: ExperiencePreferences[K]) {if (!busy && !uncertain) {applyExperience({...experience,[key]: value}); setStatus('');}}
  function move(index: number, delta: number) {const shortcuts = [...experience.shortcuts], destination = index + delta; if (destination < 0 || destination >= shortcuts.length) return; [shortcuts[index],shortcuts[destination]] = [shortcuts[destination],shortcuts[index]]; change('shortcuts',shortcuts);}
  async function refresh() {
    if (!persistence || pending.current || uncertain) return;
    pending.current = true; setBusy(true); setProblem('');
    try {const current = readExperience(await persistence.rpc('get_personal_experience_preferences',{},AbortSignal.timeout(15000)),persistence.snapshot.user_id); if (alive.current) {persistence.setSnapshot(current); applyExperience(current.preferences); setStatus('Preferências atuais carregadas. Revise antes de salvar novamente.');}}
    catch {if (alive.current) setProblem('Preferências atuais indisponíveis. Sua prévia visual não foi gravada.');}
    finally {pending.current = false; if (alive.current) setBusy(false);}
  }
  async function save() {
    if (!persistence || pending.current || (!dirty && !request.current)) return;
    const original = request.current ?? {request_id: crypto.randomUUID(), expected_revision: persistence.snapshot.revision, preferences: structuredClone(experience)};
    request.current = original; pending.current = true; setBusy(true); setProblem(''); setStatus('');
    let confirmed = false;
    try {
      const raw = await persistence.rpc('set_personal_experience_preferences',{p_input: original},AbortSignal.timeout(15000));
      const receipt = readExperience(raw,persistence.snapshot.user_id), metadata = raw as Record<string,unknown>;
      if (metadata.request_id !== original.request_id || typeof metadata.replayed !== 'boolean' || BigInt(receipt.revision) !== BigInt(original.expected_revision) + 1n || !sameExperience(receipt.preferences,original.preferences)) throw Error('Recibo incompatível');
      confirmed = true;
      if (!alive.current) return;
      request.current = null; setUncertain(false); setStatus(metadata.replayed ? 'Preferências recuperadas pelo mesmo pedido.' : 'Preferências salvas para este usuário.');
      if (BigInt(receipt.revision) >= BigInt(persistence.snapshot.revision)) persistence.setSnapshot(receipt);
      const current = readExperience(await persistence.rpc('get_personal_experience_preferences',{},AbortSignal.timeout(15000)),persistence.snapshot.user_id);
      if (alive.current) {persistence.setSnapshot(current); applyExperience(current.preferences);}
    } catch (error) {
      if (!alive.current) return;
      const e = error as {code?: string; details?: string};
      if (confirmed) setProblem('Salvamento confirmado. A leitura atual está indisponível; atualize as preferências, sem gravar outra vez.');
      else if (!uncertain && (e.code === '22023' || e.details === 'PREFERENCES_REVISION_CONFLICT' || e.details === 'PREFERENCES_REQUEST_CONFLICT')) {request.current = null; setProblem('Não foi salvo: outra sessão pode ter alterado suas preferências. Atualize e revise antes de confirmar um novo pedido.');}
      else {setUncertain(true); setProblem('Resultado ainda desconhecido. Preserve esta sessão e recupere o pedido original. Nenhum novo identificador será criado.');}
    } finally {pending.current = false; if (alive.current) setBusy(false);}
  }
  return <section className="panel personal-panel experience-settings" aria-label="Preferências de apresentação"><h2>Seu jeito de visualizar</h2>
    <p>Os ajustes são uma prévia nesta sessão. {persistence ? 'Use Salvar preferências para continuar com elas em outros dispositivos autenticados.' : 'Nesta demonstração, os ajustes ficam apenas em memória.'} Nenhum valor financeiro é alterado.</p>
    <fieldset disabled={busy || uncertain}><legend>Apresentação e conforto</legend>
      <label>Tema<select value={experience.theme} onChange={e => change('theme',e.target.value as ExperiencePreferences['theme'])}><option value="system">Seguir o sistema</option><option value="light">Claro</option><option value="dark">Escuro</option></select></label>
      <label><input type="checkbox" checked={experience.discreet} onChange={e => change('discreet',e.target.checked)}/>Ocultar valores</label>
      <label>Movimento<select value={experience.motion} onChange={e => change('motion',e.target.value as ExperiencePreferences['motion'])}><option value="system">Respeitar preferência do sistema</option><option value="reduced">Reduzir movimento</option></select></label>
      <label>Apresentação das informações<select value={experience.density} onChange={e => change('density',e.target.value as ExperiencePreferences['density'])}><option value="comfortable">Confortável</option><option value="compact">Compacta</option></select></label>
      <label><input type="checkbox" checked={experience.motivation} onChange={e => change('motivation',e.target.checked)}/>Mostrar apoio visual opcional ao progresso</label><p>Mostra no Início os dias seguidos registrando, o resumo do mês passado, os primeiros passos e os marcos das metas. Conta o hábito de registrar, nunca os valores. Não há pontos, ranking ou punição, e tudo some no modo de ocultar valores.</p>
      <h3>Ordem das ações rápidas</h3><ol>{experience.shortcuts.map((key,index) => <li key={key}><span>{shortcutNames[key]}</span><span className="shortcut-order"><button className="text-button" type="button" disabled={index===0} aria-label={`Subir ${shortcutNames[key]}`} onClick={() => move(index,-1)}>Subir</button><button className="text-button" type="button" disabled={index===experience.shortcuts.length-1} aria-label={`Descer ${shortcutNames[key]}`} onClick={() => move(index,1)}>Descer</button></span></li>)}</ol>
      <h3>Áreas no menu</h3><p>Desmarque o que você não usa. A área continua funcionando pelo endereço e volta quando você marcar de novo.</p>{(Object.keys(areaNames) as Area[]).map(key => <label key={key}><input type="checkbox" checked={!experience.hidden_areas.includes(key)} onChange={e => change('hidden_areas', e.target.checked ? experience.hidden_areas.filter(a => a !== key) : [...experience.hidden_areas, key])}/>{areaNames[key]}</label>)}
    </fieldset>
    {persistence && <div className="ledger-actions"><button className="button primary" disabled={busy || (!dirty && !uncertain)} onClick={() => void save()}>{uncertain ? 'Recuperar salvamento original' : 'Salvar preferências'}</button><button className="button secondary" disabled={busy || uncertain} onClick={() => void refresh()}>Atualizar preferências e revisar</button></div>}
    {busy && <p role="status">Aguardando confirmação das preferências…</p>}{status && <p role="status">{status}</p>}{problem && <p role="alert">{problem}</p>}
    <p>Sem notificações externas. Um fechamento forçado pode perder a recuperação em memória de um salvamento incerto.</p>
  </section>;
}
