import {useEffect, useRef, useState, type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {firstPasswordValid, passwordChecks} from '../../../../supabase/functions/_shared/first-password.ts';
import type {LocalConfig} from './local-client';

export function PilotPasswordLink({config, finish}: {config: LocalConfig; finish: () => void}) {
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'));
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  useEffect(() => {
    if (window.location.hash || window.location.search) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current || !token || !firstPasswordValid(password) || password !== confirmation) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await fetch(config.url + '/functions/v1/pilot-password', {
        method:'POST', headers:{'Content-Type':'application/json', apikey:config.key},
        body:JSON.stringify({password, token}), cache:'no-store', redirect:'error', signal:AbortSignal.timeout(30000),
      });
      if (!result.ok) throw Error();
      setToken(null);
      finish();
    } catch {
      setError('Não foi possível confirmar a criação da senha. Tente entrar com a senha escolhida. Se o link tiver expirado ou o acesso continuar bloqueado, peça um novo e-mail a quem convidou você.');
    } finally {
      setPassword('');
      setConfirmation('');
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="panel access-state">
    <h1>Crie sua senha</h1>
    {!token || !/^[a-f0-9]{56}$/.test(token) ?
      <p role="alert">Este link de acesso não está disponível. Solicite um novo e-mail a quem convidou você.</p> :
      <form className="access-form" onSubmit={event => void submit(event)}>
        <p>Use uma senha única. Seu gerenciador de senhas pode criar e guardar uma para você.</p>
        <label>Nova senha<input type={visible ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required autoComplete="new-password" aria-describedby="password-rules" /></label>
        <button type="button" className="text-button" aria-pressed={visible} onClick={() => setVisible(v => !v)}>{visible ? 'Ocultar senha' : 'Mostrar senha'}</button>
        <ul id="password-rules">{passwordChecks.map(([id, label, check]) =>
          <li key={id}>{password && check(password) ? 'Atendido' : 'Pendente'} · {label}</li>)}</ul>
        <label>Confirme a senha<input type={visible ? 'text' : 'password'} value={confirmation} onChange={e => setConfirmation(e.target.value)} required autoComplete="new-password" /></label>
        {confirmation && confirmation !== password && <p role="status">As senhas precisam ser iguais.</p>}
        {error && <p role="alert">{error}</p>}
        <button className="button primary" disabled={busy || password !== confirmation || !firstPasswordValid(password)}>{busy ? 'Salvando…' : 'Criar minha senha'}</button>
      </form>}
    <Link to="/entrar" className="text-button">Voltar para entrar</Link>
  </section>;
}
