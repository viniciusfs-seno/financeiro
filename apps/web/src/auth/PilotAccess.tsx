import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { LocalConfig } from './local-client';
import { ArrowLeft, CircleAlert, KeyRound, LockKeyhole, MailCheck } from 'lucide-react';

export function PilotInitialPassword({ client, finish }: {client:SupabaseClient; finish:()=>void}) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    if (password !== confirmation || new TextEncoder().encode(password).length > 72) {
      setError('Confirme a mesma senha nos dois campos e use até 72 bytes.');
      return;
    }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      // The previous update may have succeeded even if its response was lost.
      const checked = await client.rpc('complete_pilot_initial_password');
      if (checked.error?.message === 'PILOT_PASSWORD_CHANGE_REQUIRED') {
        const updated = await client.auth.updateUser({ password });
        if (updated.error) throw updated.error;
        const completed = await client.rpc('complete_pilot_initial_password');
        if (completed.error || completed.data !== true) throw completed.error ?? Error();
      } else if (checked.error || checked.data !== true) throw checked.error ?? Error();
      finish();
    } catch {
      setError('Não foi possível concluir a troca. Confira a senha e tente novamente ou fale com quem convidou você.');
    } finally {
      setPassword('');
      setConfirmation('');
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="panel access-state">
    <span className="access-emblem"><LockKeyhole aria-hidden="true" /></span>
    <h1>Crie sua senha</h1>
    <p>Troque a senha provisória por uma de sua escolha, com pelo menos 12 caracteres. Depois, entre novamente com a nova senha.</p>
    <form className="access-form" onSubmit={e => void submit(e)}>
      <label>Nova senha<input name="new-password" type="password" minLength={12} required autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label>Confirme a nova senha<input name="confirm-password" type="password" minLength={12} required autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
      {error && <p className="form-error access-feedback" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
      <button className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar e voltar para entrar'}</button>
    </form>
    <button className="text-button" disabled={busy} onClick={finish}>Sair desta sessão</button>
  </section>;
}

export function PilotInvitation({ client, retry, signOut }: {client:SupabaseClient; retry:()=>void; signOut:()=>void}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  async function accept(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    const token = code.trim();
    if (!/^[a-f0-9]{64}$/.test(token)) {
      setError('Confira o código do convite.');
      return;
    }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await client.rpc('accept_local_beta_invitation', { p_token:token }).abortSignal(AbortSignal.timeout(15000));
      if (result.error || result.data?.version !== 1 || result.data?.accepted !== true) {
        setError('Não foi possível confirmar o convite. Confira se ele foi enviado para esta conta ou consulte o acesso novamente.');
        return;
      }
      setCode('');
      retry();
    } catch {
      setError('O resultado não foi confirmado. Consulte o acesso novamente antes de tentar outro código.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <section className="panel access-state">
    <span className="access-emblem"><MailCheck aria-hidden="true" /></span>
    <h1>Confirme seu convite</h1>
    <p>Use o código individual recebido para a conta com que entrou.</p>
    <form className="access-form" onSubmit={e => void accept(e)}>
      <label>Código do convite<input name="invitation-code" type="password" autoComplete="off" spellCheck={false} required maxLength={64} value={code} onChange={e => setCode(e.target.value)} /></label>
      {error && <p className="form-error access-feedback" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
      <button className="button primary" disabled={busy}>{busy ? 'Confirmando…' : 'Aceitar convite'}</button>
    </form>
    <button className="text-button" disabled={busy} onClick={retry}>Consultar meu acesso</button>
    <button className="text-button" disabled={busy} onClick={signOut}>Sair desta sessão</button>
  </section>;
}

export function PilotRecovery({config, signedIn, finish}:{config:LocalConfig; signedIn:boolean; finish:()=>void}) {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [verified, setVerified] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const recovery = useRef<SupabaseClient | null>(null);
  useEffect(() => () => {
    const client = recovery.current;
    recovery.current = null;
    if (client) void client.auth.signOut({scope:'local'}).catch(() => undefined);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const client = recovery.current ??= createClient(config.url, config.key, {
        auth:{persistSession:false, autoRefreshToken:false, detectSessionInUrl:false, storageKey:`financeiro.recovery.${crypto.randomUUID()}`},
        global:{fetch:(input, init) => fetch(input, {...init, cache:'no-store', signal:AbortSignal.timeout(15000)})},
      });
      if (verified) {
        const current = await client.auth.getUser();
        if (current.error || current.data.user?.id !== verified) throw Error();
        const result = await client.auth.updateUser({password});
        if (result.error || result.data.user?.id !== verified) throw Error();
        setPassword('');
        await client.auth.signOut({scope:'local'});
        finish();
      } else if (!signedIn) {
        const result = await client.auth.verifyOtp({type:'recovery', token_hash:token.trim()});
        if (recovery.current !== client) { await client.auth.signOut({scope:'local'}); return; }
        setToken('');
        if (result.error || !result.data.session || !result.data.user) throw Error();
        setVerified(result.data.user.id);
      }
    } catch {
      setPassword('');
      setError(verified ? 'Não foi possível atualizar a senha. Confira os requisitos ou solicite um novo código.' : 'Não foi possível verificar o código. Confira se ainda está válido.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <section className="panel access-state">
    <span className="access-emblem"><KeyRound aria-hidden="true" /></span>
    <h1>Recuperar acesso</h1>
    {signedIn && !verified && !busy ? <p>Encerre esta sessão antes de usar um código de recuperação.</p> :
      <form className="access-form" onSubmit={e => void submit(e)}>
        {verified ? <label>Nova senha<input name="new-password" type="password" required minLength={12} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label> :
          <label>Código de recuperação<input name="recovery-code" type="password" required maxLength={56} pattern="[a-f0-9]{56}" autoComplete="off" spellCheck={false} value={token} onChange={e => setToken(e.target.value)} /></label>}
        {error && <p className="form-error access-feedback" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
        <button className="button primary" disabled={busy}>{verified ? 'Salvar nova senha' : 'Verificar código'}</button>
      </form>}
    <button className="text-button access-back" disabled={busy} onClick={finish}><ArrowLeft size={17} aria-hidden="true" />Voltar para entrar</button>
  </section>;
}
