import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { ArrowUpRight, CircleAlert, Eye, EyeOff, KeyRound, LockKeyhole, LogIn, PauseCircle, Waves } from 'lucide-react';
import { clearAuthStorage, createLocalClient, localConfig, rehearsalConfig, type LocalConfig } from './local-client';
import { PilotInitialPassword, PilotInvitation, PilotRecovery } from './PilotAccess';
import { OnboardingInputError, readCompletion, readContext, readSnapshot, type AccountSnapshot, type Context, type OnboardingRequest } from './contracts';
import { Onboarding } from './Onboarding';
import { PersonalSpace } from './PersonalSpace';
import { submitAccount } from '../features/accounts/submit-account';
import type { Params, Rpc } from '../features/ledger/contracts';
import { centralOriginReader } from '../features/central/client';
import {ExperienceBoundary} from '../features/experience/Experience';
import {Privacy,type PrivacyAccess} from '../features/privacy/Privacy';
import {useProtectedOperations} from '../pwa/protection';

function AccessFrame({ children }: { children: React.ReactNode }) {
  return <main className="access-page">
    <header className="access-brand">
      <Link className="brand" to="/entrar"><span className="brand-symbol"><Waves aria-hidden="true" /></span>Financeiro</Link>
      <span className="local-pill">{config?.profile === 'piloto' ? 'Piloto privado' : config?.profile ? 'Homologação' : 'Desenvolvimento local'}</span>
    </header>
    {children}
    <footer className="access-footer"><Link className="access-back" to="/demo">Explorar demonstração sem entrar <ArrowUpRight size={15} aria-hidden="true" /></Link></footer>
  </main>;
}
function Login({ client }: { client: SupabaseClient }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const pending = useRef(false);
  async function login(event: React.FormEvent) {
    event.preventDefault(); if (pending.current) return;
    const validEmail = config?.profile ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) : /^[\w.+-]+@example\.invalid$/.test(email);
    if (!validEmail || !password) { setError(config?.profile ? 'Informe seu e-mail e a senha.' : 'Use um usuário fictício @example.invalid e sua senha local.'); return; }
    pending.current = true; setBusy(true); setError('');
    try {
      const { error } = await client.auth.signInWithPassword({ email, password });
      setPassword('');
      if (error) {
        if (error.code === 'invalid_credentials') {
          setError('E-mail ou senha incorretos. Se este é seu primeiro acesso, use o link recebido por e-mail para criar a senha.');
        } else if (error.code === 'email_not_confirmed') {
          setError('Confirme seu e-mail pelo link de primeiro acesso antes de entrar.');
        } else if (error.status === 429) {
          setError('Muitas tentativas seguidas. Aguarde um pouco antes de tentar novamente.');
        } else {
          setError('O acesso está indisponível agora. Verifique a conexão e tente novamente.');
        }
      }
    } catch { setPassword(''); setError(config?.profile ? 'Conexão indisponível. Tente novamente.' : 'Conexão local indisponível. Tente novamente.'); }
    finally { pending.current = false; setBusy(false); }
  }
  return <AccessFrame><section className="panel access-card" aria-labelledby="login-title">
    <header className="access-card-heading">
      <span className="access-emblem"><LockKeyhole aria-hidden="true" /></span>
      <h1 id="login-title">Entre no seu espaço</h1>
      <p>{config?.profile === 'piloto' ? 'Use seu e-mail cadastrado e a senha que você criou.' : config?.profile ? 'Use o e-mail do convite e a senha que você escolheu.' : 'Use a conta de teste criada neste computador.'}</p>
    </header>
    <form className="access-form" aria-busy={busy} onSubmit={e => void login(e)} noValidate>
      <label>{config?.profile === 'piloto' ? 'E-mail' : config?.profile ? 'E-mail de homologação' : 'E-mail de teste'}<input name="email" type="email" autoComplete="username" spellCheck={false} value={email} onChange={e => setEmail(e.target.value)} /></label>
      <div>
        <label htmlFor="login-password">{config?.profile ? 'Senha' : 'Senha local'}</label>
        <div className="access-input-action">
          <input id="login-password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" spellCheck={false} value={password} onChange={e => setPassword(e.target.value)} />
          <button type="button" className="icon-button" aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'} aria-controls="login-password" onClick={() => setVisible(value => !value)}>
            {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {error && <p className="form-error access-feedback" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
      <button className="button primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}{!busy && <LogIn size={17} aria-hidden="true" />}</button>
    </form>
    {config?.profile && <Link className="text-button access-back" to="/recuperar"><KeyRound size={17} aria-hidden="true" />Usar código de recuperação</Link>}
  </section></AccessFrame>;
}
type Load = { kind: 'loading' } | { kind: 'invite' } | { kind: 'password' } | { kind: 'password-expired' } | { kind: 'password-sign-in' } | { kind: 'suspended' } | { kind: 'error' } | { kind: 'context'; context: Context; snapshot: AccountSnapshot | null };
function SessionSpace({ client, signOut, user }: { client: SupabaseClient; signOut: () => void; user: string }) {
  const protectedOperation=useProtectedOperations();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const { pathname } = useLocation();
  const rpc: Rpc = useCallback(async (method: string, params: Params, signal: AbortSignal) => {
    const response = await client.rpc(method, params).abortSignal(AbortSignal.any([signal, AbortSignal.timeout(15000)]));
    if (response.error) throw response.error;
    return response.data;
  }, [client]);
  const privacy:PrivacyAccess={user,reauthenticate:async password=>{
    const current=await client.auth.getUser();
    if(current.error||current.data.user?.id!==user||!current.data.user.email||(!config?.profile&&!current.data.user.email.endsWith('@example.invalid')))throw Error('IDENTITY_REQUIRED');
    const result=await client.auth.signInWithPassword({email:current.data.user.email,password});
    if(result.error||result.data.user?.id!==user)throw Error('REAUTH_REQUIRED');
  }};
  useEffect(() => {
    const current = ++generation.current, abort = new AbortController();
    async function load() {
      try {
        if (config?.profile) {
          const access = await client.rpc('confirm_beta_financial_access').abortSignal(AbortSignal.any([abort.signal,AbortSignal.timeout(15000)]));
          if (generation.current !== current) return;
          if (access.error?.code === '42501') {
            const passwordState = {
              PILOT_PASSWORD_CHANGE_REQUIRED: 'password',
              PILOT_PASSWORD_EXPIRED: 'password-expired',
              PILOT_PASSWORD_SIGN_IN_AGAIN: 'password-sign-in',
              PILOT_SUSPENDED: 'suspended',
            } as const;
            const kind = passwordState[access.error.message as keyof typeof passwordState];
            if (kind) { setLoad({ kind }); return; }
          }
          if (access.error?.code === '42501' && access.error.message === 'PILOT_ACCESS_REQUIRED') {
            setLoad({ kind:'invite' });
            return;
          }
          if (access.error || access.data !== true) throw Error('Acesso de homologação indisponível');
        }
        const response = await client.rpc('get_personal_onboarding_context').abortSignal(abort.signal);
        if (response.error) throw response.error;
        const context = readContext(response.data);
        let snapshot: AccountSnapshot | null = null;
        if (context.state === 'ready') {
          const response = await client.rpc('get_personal_account_snapshot').abortSignal(abort.signal);
          if (response.error) throw response.error;
          snapshot = readSnapshot(response.data);
          if (snapshot.space_id !== context.space_id || !snapshot.accounts.some(a => a.id === context.first_asset_account_id)) throw new Error('Contexto incompatível');
        }
        if (generation.current === current) setLoad({ kind: 'context', context, snapshot });
      } catch { if (generation.current === current) setLoad({ kind: 'error' }); }
    }
    void load();
    return () => { generation.current = current + 1; abort.abort(); };
  }, [client, revision]);
  async function submit(request: OnboardingRequest, suggestions = false) {
    const current = generation.current;
    // Reconcile before retry: the response may have been lost after COMMIT.
    const before = await client.rpc('get_personal_onboarding_context');
    if (before.error) throw before.error;
    const context = readContext(before.data);
    if (context.state !== 'ready') {
      if (context.state !== 'not_started') { if (generation.current === current) setRevision(r => r + 1); return; }
      const result = await client.rpc('complete_personal_onboarding', request);
      if (result.error) {
        const reconciled = await client.rpc('get_personal_onboarding_context');
        if (reconciled.error) throw new Error('Resultado pendente');
        const state = readContext(reconciled.data).state;
        if (state === 'not_started' && result.error.code === '22023') throw new OnboardingInputError();
        if (state !== 'ready') throw new Error('Resultado pendente');
      } else readCompletion(result.data, request);
      // Best effort after the space exists: the person can add them later in Categorias.
      if (suggestions) await client.rpc('add_suggested_categories');
    }
    if (generation.current === current) { setLoad({ kind: 'loading' }); setRevision(r => r + 1); }
  }
  if (load.kind === 'loading') return <AccessFrame><section className="panel access-state"><h1>Preparando seu espaço</h1><p role="status">Consultando seu primeiro uso com segurança…</p><button className="text-button" onClick={signOut}>Sair desta sessão</button></section></AccessFrame>;
  if (load.kind === 'password') return <AccessFrame><PilotInitialPassword client={client} finish={signOut}/></AccessFrame>;
  if (load.kind === 'password-expired' || load.kind === 'password-sign-in') return <AccessFrame><section className="panel access-state">
    <h1>{load.kind === 'password-expired' ? 'Senha provisória expirada' : 'Entre com sua nova senha'}</h1>
    {load.kind === 'password-expired' && <p>Peça uma nova senha provisória a quem convidou você.</p>}
    <button className="button primary" onClick={signOut}>Voltar para entrar</button>
  </section></AccessFrame>;
  if (load.kind === 'invite') return <AccessFrame><PilotInvitation client={client} retry={() => { setLoad({ kind:'loading' });setRevision(r => r + 1); }} signOut={signOut}/></AccessFrame>;
  if (load.kind === 'suspended') return <AccessFrame><section className="panel access-card">
    <header className="access-card-heading"><span className="access-emblem"><PauseCircle aria-hidden="true" /></span><h1>Operação financeira pausada</h1><p>Seu login funcionou. Os dados financeiros estarão disponíveis quando o acesso ao piloto for liberado.</p></header>
    <button className="button secondary" onClick={signOut}>Sair desta sessão</button>
  </section><Privacy rpc={rpc} access={privacy} space={null} live={config?.profile === 'piloto'}/></AccessFrame>;
  if (load.kind === 'error') return <AccessFrame><section className="panel access-state"><h1>Não conseguimos consultar seu espaço</h1><p role="alert">Verifique a conexão e tente novamente.</p><button className="button primary" disabled={protectedOperation} onClick={() => { setLoad({ kind: 'loading' }); setRevision(r => r + 1); }}>Tentar novamente</button><button className="text-button" onClick={signOut}>Sair desta sessão</button></section><Privacy rpc={rpc} access={privacy} space={null} live={config?.profile === 'piloto'}/></AccessFrame>;
  if (load.context.state === 'not_started') {
    if (pathname !== '/comecar') return <Navigate to="/comecar" replace />;
    return <AccessFrame><Onboarding submit={submit} signOut={signOut} live={config?.profile === 'piloto'} /></AccessFrame>;
  }
  if (load.context.state !== 'ready' || !load.snapshot) return <AccessFrame><section className="panel access-state"><h1>{load.context.state === 'legacy_review_required' ? 'Seu espaço precisa de revisão' : 'Vínculo inconsistente'}</h1><p role="alert">Não criaremos outro espaço nem alteraremos os registros existentes. É necessária uma revisão técnica local.</p><button className="button secondary" onClick={signOut}>Sair desta sessão</button></section></AccessFrame>;
  if (!pathname.startsWith('/app')) return <Navigate to="/app" replace />;
  const space = load.context.space_id;
  const firstAsset = load.context.first_asset_account_id;
  async function refreshAccounts() {
    const current = generation.current;
    const response = await client.rpc('get_personal_account_snapshot').abortSignal(AbortSignal.timeout(15000));
    if (response.error) throw response.error;
    const snapshot = readSnapshot(response.data);
    if (generation.current !== current || snapshot.space_id !== space || !snapshot.accounts.some(a => a.id === firstAsset)) throw new Error('Consulta descartada');
    setLoad(previous => previous.kind === 'context' && previous.context.state === 'ready' && previous.context.space_id === space
      ? { ...previous, snapshot } : previous);
    return snapshot;
  }
  return <ExperienceBoundary key={user} rpc={rpc} user={user} signOut={signOut}><PersonalSpace rpc={rpc} snapshot={load.snapshot} signOut={signOut}
    privacy={privacy} rehearsal={!!config?.profile} live={config?.profile === 'piloto'}
    readOrigins={centralOriginReader(rpc,space)}
    submitAccount={(request, signal) => submitAccount(client, request, space, signal)} refreshAccounts={refreshAccounts}
    refresh={() => { setLoad({ kind: 'loading' }); setRevision(r => r + 1); }} /></ExperienceBoundary>;
}
function AuthLifecycle({ config, reset }: { config: LocalConfig; reset: () => void }) {
  const [runtime, setRuntime] = useState<ReturnType<typeof createLocalClient> | null>(null);
  const [session, setSession] = useState<Session | null | undefined>();
  const [failed, setFailed] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    let instance: ReturnType<typeof createLocalClient> | undefined;
    // StrictMode's abandoned setup must not create a client.
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        instance = createLocalClient(config);
        setRuntime(instance);
        instance.client.auth.onAuthStateChange((_event, value) => { if (active) setSession(value); });
      } catch { if (active) setFailed(true); }
    });
    return () => { active = false; instance?.dispose(); };
  }, [config]);
  useEffect(() => {
    if (!session?.expires_at) return;
    // Fail closed at expiry if token refresh is unavailable/offline.
    const timer = setTimeout(reset, Math.max(0, session.expires_at * 1000 - Date.now()));
    return () => clearTimeout(timer);
  }, [session, reset]);
  function signOut() {
    // Clear the UI and abort old requests immediately. Revocation uses a separate
    // bounded request so disposing the old SDK cannot cancel the logout itself.
    if (session) void fetch(config.url + '/auth/v1/logout?scope=local', {
      method: 'POST', headers: { apikey: config.key, Authorization: `Bearer ${session.access_token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    }).catch(() => undefined);
    reset();
  }
  if (failed) return <AccessFrame><section className="panel access-state"><h1>Sessão local indisponível</h1><p role="alert">Permita o armazenamento de sessão nesta aba e recarregue.</p></section></AccessFrame>;
  if (!runtime || session === undefined) return <AccessFrame><p role="status">Verificando sessão local…</p></AccessFrame>;
  if (config.profile && pathname === '/primeiro-acesso') return <AccessFrame><PilotPasswordLink config={config} finish={() => { signOut(); navigate('/entrar',{replace:true}); }}/></AccessFrame>;
  if (config.profile && pathname === '/recuperar') return <AccessFrame><PilotRecovery config={config} signedIn={!!session} finish={() => { signOut(); navigate('/entrar',{replace:true}); }}/></AccessFrame>;
  if (!session) return pathname === '/entrar' ? <Login client={runtime.client} /> : <Navigate to="/entrar" replace />;
  return <SessionSpace key={session.user.id} user={session.user.id} client={runtime.client} signOut={signOut} />;
}
const PilotPasswordLink = lazy(() => import('./PilotPasswordLink').then(module => ({default:module.PilotPasswordLink})));
const profile = import.meta.env.VITE_FINANCEIRO_PROFILE;
const config = profile ? rehearsalConfig(profile, import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, import.meta.env.VITE_FINANCEIRO_WEB_ORIGIN, window.location.origin)
  : localConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
export default function ConnectedApp() {
  const [generation, setGeneration] = useState(0);
  function reset() { clearAuthStorage(); setGeneration(g => g + 1); }
  if (!config) return <AccessFrame><section className="panel access-state"><h1>Seu ambiente local ainda não está conectado</h1><p>Inicie o Supabase e execute <code>npm run web:local</code>. Nenhum projeto hospedado é utilizado.</p><Link to="/demo" className="button primary">Explorar demonstração</Link></section></AccessFrame>;
  return <AuthLifecycle key={generation} config={config} reset={reset} />;
}
