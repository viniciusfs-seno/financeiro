import {useEffect, useRef, useState, type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft, ArrowRight, CheckCircle2, Circle, CircleAlert, Eye, EyeOff, LockKeyhole} from 'lucide-react';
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
  const usableLink = token !== null && /^[a-f0-9]{56}$/.test(token);
  const checks = passwordChecks.map(([id,label,check]) => ({id,label,done:!!password && check(password)}));
  const fulfilled = checks.filter(check => check.done).length;

  useEffect(() => {
    if (window.location.hash || window.location.search) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current || !usableLink || !firstPasswordValid(password) || password !== confirmation) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await fetch(config.url + '/functions/v1/pilot-password', {
        method:'POST', headers:{'Content-Type':'application/json', apikey:config.key},
        body:JSON.stringify({password, token}), cache:'no-store', redirect:'error', signal:AbortSignal.timeout(30000),
      });
      if (!result.ok) {
        if (result.status === 400) {
          setToken(null);
          setError('Este link pode ter expirado ou já ter sido usado. Peça um novo e-mail de primeiro acesso e abra o link mais recente.');
        } else {
          setError('O servidor não confirmou a gravação. Tente entrar com a senha escolhida. Se ela não funcionar, peça um novo link.');
        }
        return;
      }
      setToken(null);
      finish();
    } catch {
      setError('A conexão foi interrompida antes da confirmação. Tente entrar com a senha escolhida. Se ela não funcionar, peça um novo link.');
    } finally {
      setPassword('');
      setConfirmation('');
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="panel access-card" aria-labelledby="first-password-title">
    <header className="access-card-heading">
      <span className="access-emblem"><LockKeyhole aria-hidden="true" /></span>
      <h1 id="first-password-title">Crie sua senha</h1>
      {usableLink && <p>Crie a senha que você vai usar para entrar no Financeiro.</p>}
    </header>
    {!usableLink ?
      <p className="form-error access-feedback" role="alert"><CircleAlert size={18} aria-hidden="true" />{error || 'Este link de acesso não está disponível. Peça um novo e-mail de primeiro acesso e abra o link mais recente.'}</p> :
      <form className="access-form" aria-busy={busy} onSubmit={event => void submit(event)}>
        <div>
          <label htmlFor="first-password">Nova senha</label>
          <div className="access-input-action">
            <input id="first-password" name="new-password" type={visible ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required autoComplete="new-password" spellCheck={false} aria-describedby="password-rules" />
            <button type="button" className="icon-button" aria-label={visible ? 'Ocultar senhas' : 'Mostrar senhas'} aria-controls="first-password first-password-confirmation" onClick={() => setVisible(value => !value)}>
              {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <label>Confirme a senha<input id="first-password-confirmation" name="confirm-password" type={visible ? 'text' : 'password'} value={confirmation} onChange={e => setConfirmation(e.target.value)} required autoComplete="new-password" spellCheck={false} aria-invalid={!!confirmation && confirmation !== password} aria-describedby={confirmation && confirmation !== password ? 'password-mismatch' : undefined} /></label>
        {confirmation && confirmation !== password && <p id="password-mismatch" className="access-field-error" role="status">As senhas precisam ser iguais.</p>}
        <div id="password-rules" className="password-rules">
          <p className="password-rules-heading"><strong>Requisitos da senha</strong><span role="status">{fulfilled} de {checks.length} atendidos</span></p>
          <ul>{checks.map(({id,label,done}) => <li key={id} data-valid={done}>
            {done ? <CheckCircle2 size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}
            <span><span className="sr-only">{done ? 'Atendido: ' : 'Pendente: '}</span>{label}</span>
          </li>)}</ul>
        </div>
        {error && <p className="form-error access-feedback" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
        <button className="button primary" disabled={busy || password !== confirmation || !firstPasswordValid(password)}>{busy ? 'Salvando…' : 'Criar minha senha'}{!busy && <ArrowRight size={17} aria-hidden="true" />}</button>
      </form>}
    <Link to="/entrar" className="text-button access-back"><ArrowLeft size={17} aria-hidden="true" />Voltar para entrar</Link>
  </section>;
}
