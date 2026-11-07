import { useEffect, useRef, useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, Check, Eye, EyeOff, Wallet, X } from 'lucide-react';
import { Money } from '../../components/ui';
import { usePreferences } from '../../components/preferences';
import { civilLabel } from '../../lib/money';
import type { AccountSnapshot } from '../../auth/contracts';
import {useOperationProtection} from '../../pwa/protection';
import { AccountConflictError, AccountFieldError, AccountInputError, prepareAccount, type AccountReceipt, type AccountRequest } from './contracts';

interface Props {
  snapshot: AccountSnapshot;
  submit: (request: AccountRequest, signal: AbortSignal) => Promise<AccountReceipt>;
  refresh: () => Promise<AccountSnapshot>;
  close: () => void;
  signOut: () => void;
  restoreFocus: () => void;
  checkAccounts: () => void;
}
export function NewAccount({ snapshot, submit, refresh, close, signOut, restoreFocus, checkAccounts }: Props) {
  const { hidden, setHidden } = usePreferences();
  const [name, setName] = useState(''), [amount, setAmount] = useState('0,00');
  const [date, setDate] = useState(snapshot.as_of);
  const [request, setRequest] = useState<AccountRequest | null>(null);
  const [receipt, setReceipt] = useState<AccountReceipt | null>(null);
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState(''), [updated, setUpdated] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [canDismiss, setCanDismiss] = useState(false);
  const pending = useRef(false), heading = useRef<HTMLHeadingElement>(null);
  const controller = useRef<AbortController | null>(null);
  useOperationProtection(busy || uncertain);
  useEffect(() => {
    const abort = new AbortController(); controller.current = abort;
    return () => { abort.abort(); controller.current = null; };
  }, []);
  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setCanDismiss(true), 500);
    return () => clearTimeout(timer);
  }, [receipt]);
  function focusHeading() { requestAnimationFrame(() => heading.current?.focus()); }
  function review(event: FormEvent) {
    event.preventDefault(); setError(''); setFieldError('');
    try {
      const fields = prepareAccount(name, amount, date, snapshot.as_of);
      setRequest({ p_request_id: crypto.randomUUID(), ...fields }); focusHeading();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Revise os campos.');
      const field = error instanceof AccountFieldError ? error.field : 'name'; setFieldError(field);
      requestAnimationFrame(() => document.getElementById(`account-${field}`)?.focus());
    }
  }
  async function updateAccounts(result: AccountReceipt, signal: AbortSignal) {
    try {
      const next = await refresh();
      if (next.space_id !== snapshot.space_id || !next.accounts.some(a => a.id === result.account_id)) throw new Error();
      if (!signal.aborted) { setUpdated(true); setError(''); }
    } catch {
      if (!signal.aborted) setError('Sua conta foi criada, mas não conseguimos atualizar os saldos. Atualize as contas; não é necessário criá-la novamente.');
    }
  }
  async function confirm() {
    const signal = controller.current?.signal;
    if (!request || !signal || pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const result = await submit(request, signal);
      if (signal.aborted) return;
      setReceipt(result); setUncertain(false); focusHeading();
      await updateAccounts(result, signal);
    } catch (error) {
      if (signal.aborted) return;
      const rejected = error instanceof AccountInputError;
      const conflicted = error instanceof AccountConflictError; setConflict(conflicted);
      setUncertain(!rejected);
      setError(rejected || conflicted ? error.message : 'Não foi possível confirmar o resultado. Verifique e tente novamente: consultaremos o recibo e repetiremos o mesmo pedido, sem criar outra conta.'); focusHeading();
    } finally { pending.current = false; if (!signal.aborted) setBusy(false); }
  }
  async function retryRead() {
    const signal = controller.current?.signal;
    if (!receipt || !signal || pending.current) return;
    pending.current = true; setBusy(true);
    try { await updateAccounts(receipt, signal); }
    finally { pending.current = false; if (!signal.aborted) setBusy(false); }
  }
  async function checkCurrentAccounts() {
    const signal=controller.current?.signal;
    if(!signal||pending.current)return;
    pending.current=true;setBusy(true);setError('');
    // Read before explicitly leaving this dialog. A context refresh while its
    // uncertainty guard is still mounted either refuses or loses other requests.
    try{await refresh();if(!signal.aborted)checkAccounts();}
    catch{if(!signal.aborted)setError('Não foi possível consultar as contas atuais. Mantenha esta tela e tente consultar novamente. Nenhuma nova conta foi solicitada.');}
    finally{pending.current=false;if(!signal.aborted)setBusy(false);}
  }
  const title = receipt ? 'Sua conta está criada.' : request ? 'Vamos conferir sua conta?' : 'Adicionar conta manual';
  const locked = busy || uncertain || (!!receipt && !canDismiss);
  return <Dialog.Root open onOpenChange={open => { if (!open && !locked) close(); }}><Dialog.Portal>
    <Dialog.Overlay className="dialog-overlay" />
    <Dialog.Content className="dialog-content composer account-composer" onOpenAutoFocus={event => {
      event.preventDefault(); heading.current?.focus();
    }} onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }}
      onPointerDownOutside={event => event.preventDefault()} onEscapeKeyDown={event => { if (locked) event.preventDefault(); }}>
      <div className="composer-header"><span className="eyebrow">CONTAS · AMBIENTE LOCAL</span>
        <Dialog.Title asChild><h2 ref={heading} tabIndex={-1}>{title}</h2></Dialog.Title>
        <Dialog.Description>Uma conta para organizar o que você tem. Use somente informações fictícias.</Dialog.Description>
        <button className="icon-button account-privacy" aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'} aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button>
        <button className="icon-button account-close" aria-label="Fechar cadastro de conta" disabled={locked} onClick={close}><X aria-hidden="true" /></button>
      </div>
      {error && <p id="account-error" className="form-error" role="alert">{error}</p>}
      {request ? <><dl className="review-list"><div><dt>Conta manual</dt><dd>{request.p_name}</dd></div><div><dt>Saldo inicial</dt><dd><Money minor={request.p_opening_amount_minor} /></dd></div><div><dt>Data de abertura</dt><dd>{civilLabel(request.p_opening_on)}</dd></div><div><dt>Fuso horário</dt><dd>{snapshot.timezone}</dd></div></dl>
        <p className="onboarding-note">Saldo inicial é patrimônio, não receita. {request.p_opening_amount_minor === '0' ? 'Com saldo zero, nenhum lançamento de abertura é criado.' : 'Informe apenas o patrimônio inicial desta conta. Para mover dinheiro entre contas já cadastradas, será necessário registrar uma transferência.'}</p>
        {receipt ? <><div className="account-confirmation" role="status"><Check aria-hidden="true" /><p>{updated ? 'Conta consultada e saldos atualizados.' : 'Gravação confirmada pelo banco.'}</p></div>
          <details className="account-receipt"><summary>Comprovante da conta</summary><p className="receipt-id">Conta: {receipt.account_id}</p><p className="receipt-id">{receipt.entry_id ? `Abertura: ${receipt.entry_id}` : 'Sem lançamento de abertura.'}</p><p className="receipt-id">Pedido: {request.p_request_id}</p></details>
          <div className="access-actions">{!updated && <button className="button primary" disabled={busy} onClick={() => void retryRead()}>{busy ? 'Atualizando…' : 'Atualizar contas'}</button>}<button className="button secondary" disabled={busy || !canDismiss} onClick={close}>Ver minhas contas</button></div>
        </> : <><div className="access-actions">{!conflict && <button className="button primary" disabled={busy} onClick={() => void confirm()}><Wallet size={18} aria-hidden="true" />{busy ? 'Verificando e criando…' : uncertain ? 'Verificar e tentar novamente' : 'Criar conta manual'}</button>}<button className="button secondary" disabled={busy || uncertain} onClick={() => { setRequest(null); setError(''); focusHeading(); }}><ArrowLeft size={16} aria-hidden="true" />Voltar e revisar</button></div>
          <p className="onboarding-note">Se fechar ou recarregar após enviar, confira suas contas antes de fazer outro pedido. Sair do formulário não cancela uma operação já enviada.</p>
          {uncertain && <button className="text-button" disabled={busy} onClick={()=>void checkCurrentAccounts()}>Fechar e conferir contas</button>}</>}
      </> : <form className="access-form" noValidate onSubmit={review}>
        <label htmlFor="account-name">Nome da conta<input id="account-name" value={name} onChange={e => setName(e.target.value)} autoComplete="off" aria-invalid={fieldError === 'name'} aria-describedby={fieldError === 'name' ? 'account-error' : undefined} /></label>
        <div className="onboarding-fields"><label htmlFor="account-amount">Saldo inicial (R$)<input id="account-amount" type={hidden ? 'password' : 'text'} inputMode="decimal" autoComplete="off" value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={fieldError === 'amount'} aria-describedby={fieldError === 'amount' ? 'account-error account-opening-help' : 'account-opening-help'} /></label><label htmlFor="account-date">Data de abertura<input id="account-date" type="date" min="1900-01-01" max={snapshot.as_of} value={date} onChange={e => setDate(e.target.value)} aria-invalid={fieldError === 'date'} aria-describedby={fieldError === 'date' ? 'account-error' : undefined} /></label></div>
        <p id="account-opening-help" className="onboarding-note">Comece em zero ou informe o saldo que esta conta tinha na data escolhida. Referência consultada: {civilLabel(snapshot.as_of)}, no fuso {snapshot.timezone}. Você revisará antes de gravar.</p>
        <div className="access-actions"><button className="button primary" type="submit">Revisar conta</button><button className="button secondary" type="button" onClick={close}>Cancelar</button></div>
      </form>}
      <button className="text-button account-signout" onClick={signOut}>Sair desta sessão</button>
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
