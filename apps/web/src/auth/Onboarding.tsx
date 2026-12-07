import { useRef, useState } from 'react';
import { CircleAlert, Wallet } from 'lucide-react';
import { parseBRL, parseCivilDate } from '@financeiro/domain';
import { formatMinor, civilLabel, maskCents } from '../lib/money';
import { OnboardingInputError, todayInZone, type OnboardingRequest } from './contracts';
import {useOperationProtection} from '../pwa/protection';

export function Onboarding({ submit, signOut, live=false }: { live?:boolean; submit: (request: OnboardingRequest, suggestions: boolean) => Promise<void>; signOut: () => void }) {
  const [space, setSpace] = useState('Meu espaço');
  const [account, setAccount] = useState('Minha conta manual');
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [amount, setAmount] = useState('0,00');
  const [date, setDate] = useState(() => todayInZone('America/Sao_Paulo'));
  const [suggestions, setSuggestions] = useState(true);
  const [request, setRequest] = useState<OnboardingRequest | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useOperationProtection(busy || uncertain);
  const zones = [...new Set(['America/Sao_Paulo', 'UTC', ...Intl.supportedValuesOf('timeZone')])];
  function review(event: React.FormEvent) {
    event.preventDefault(); setError('');
    try {
      const clean = (value: string) => value.replace(/^ +| +$/g, '');
      if (![space,account].every(v => [...clean(v)].length >= 1 && [...clean(v)].length <= 100)) throw new Error('Use nomes de 1 a 100 caracteres.');
      const minor = parseBRL(amount);
      if (minor < 0n) throw new Error('O saldo inicial deve ser zero ou positivo.');
      parseCivilDate(date);
      if (date > todayInZone(timezone)) throw new Error('A data de abertura não pode estar no futuro.');
      setRequest({ p_request_id: crypto.randomUUID(), p_space_name: clean(space), p_account_name: clean(account), p_timezone: timezone, p_opening_amount_minor: minor.toString(), p_opening_on: date });
      requestAnimationFrame(() => heading.current?.focus());
    } catch (error) { setError(error instanceof Error ? error.message : 'Revise os campos.'); }
  }
  async function confirm() {
    if (!request || submitting.current) return;
    submitting.current = true; setBusy(true); setError('');
    try { await submit(request, suggestions); }
    catch (error) {
      const rejected = error instanceof OnboardingInputError;
      setUncertain(!rejected);
      setError(rejected ? error.message : 'Não foi possível confirmar o resultado. Ao tentar novamente, verificaremos o estado e repetiremos o mesmo pedido, sem duplicar a abertura.');
    } finally { submitting.current = false; setBusy(false); }
  }
  return <section className="onboarding-card panel"><span className="access-emblem"><Wallet aria-hidden="true" /></span>
    <h1 ref={heading} tabIndex={-1}>{request ? 'Tudo certo para começar?' : live ? 'Configure sua primeira conta' : 'Um começo com clareza.'}</h1>
    <p className="access-intro">Crie seu espaço e uma conta manual. {live ? 'Dê um nome à conta e informe o saldo na data de abertura.' : 'Use somente informações fictícias neste ambiente de teste.'}</p>
    {error && <p className="form-error access-feedback" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
    {request ? <><dl className="review-list"><div><dt>Espaço</dt><dd>{request.p_space_name}</dd></div><div><dt>Conta manual</dt><dd>{request.p_account_name}</dd></div><div><dt>Saldo inicial</dt><dd>{formatMinor(request.p_opening_amount_minor)}</dd></div><div><dt>Data de abertura</dt><dd>{civilLabel(request.p_opening_on)}</dd></div><div><dt>Fuso horário</dt><dd>{request.p_timezone}</dd></div><div><dt>Categorias sugeridas</dt><dd>{suggestions ? 'Sim, você pode editar depois' : 'Não'}</dd></div></dl>
      <p className="onboarding-note">Saldo inicial é patrimônio, não receita. {request.p_opening_amount_minor === '0' ? 'Com saldo zero, nenhum lançamento contábil será criado.' : 'A abertura será registrada em uma operação atômica e balanceada.'}</p>
      <div className="access-actions"><button className="button primary" disabled={busy} onClick={() => void confirm()}>{busy ? 'Verificando e concluindo…' : uncertain ? 'Tentar de novo' : 'Criar meu espaço'}</button><button className="button secondary" disabled={busy || uncertain} onClick={() => { setRequest(null); requestAnimationFrame(() => heading.current?.focus()); }}>Voltar e revisar</button></div>
    </> : <form className="access-form" onSubmit={review} noValidate>
      <label>Nome do espaço<input value={space} onChange={e => setSpace(e.target.value)} autoComplete="off" /></label>
      <label>Nome da primeira conta<input value={account} onChange={e => setAccount(e.target.value)} autoComplete="off" /></label>
      <div className="onboarding-fields"><label>Saldo inicial (R$)<input value={amount} onChange={e => setAmount(maskCents(e.target.value))} inputMode="decimal" autoComplete="off" aria-describedby="opening-help" /></label><label>Data de abertura<input type="date" min="1900-01-01" max={todayInZone(timezone)} value={date} onChange={e => setDate(e.target.value)} /></label></div>
      <label>Fuso horário<select value={timezone} onChange={e => setTimezone(e.target.value)}>{zones.map(zone => <option key={zone}>{zone}</option>)}</select></label>
      <p id="opening-help" className="onboarding-note">{live ? 'Informe quanto havia nessa conta na data escolhida. Se ela estava zerada, deixe R$ 0,00. Para registrar uma receita ou despesa, use Novo lançamento depois de configurar a conta.' : 'Informe o valor que a conta tinha nessa data, a partir de zero. Você revisará tudo antes de gravar.'}</p>
      <label className="ledger-check"><input type="checkbox" checked={suggestions} onChange={e => setSuggestions(e.target.checked)} />Começar com categorias sugeridas (Alimentação, Transporte, Salário…), que você pode renomear ou arquivar</label>
      <button className="button primary" type="submit">Revisar primeiro uso</button>
    </form>}
    <button className="text-button" onClick={signOut}>Sair desta sessão</button>
  </section>;
}
