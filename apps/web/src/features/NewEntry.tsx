import { useEffect, useRef, useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, ArrowRight, Check, CheckCheck, X, Wallet } from 'lucide-react';
import { parseBRL, parseCivilDate } from '@financeiro/domain';
import { REFERENCE_DATE, type AccountView } from '../data/demo';
import { usePreferences } from '../components/preferences';
import { Money } from '../components/ui';
import { civilLabel } from '../lib/money';

type Kind = 'expense' | 'income' | 'transfer';
const labels: Record<Kind, string> = { expense: 'Despesa', income: 'Receita', transfer: 'Transferência' };
interface Draft { kind: Kind; amount: string; accountId: string; destinationId: string; description: string; date: string }
type Errors = Partial<Record<keyof Draft, string>>;
export function NewEntry({ accounts, close, restore }: { accounts: AccountView[]; close: () => void; restore: () => void }) {
  const { hidden } = usePreferences();
  const [draft, setDraft] = useState<Draft>({ kind: 'expense', amount: '', accountId: accounts[0]?.id ?? '', destinationId: accounts[1]?.id ?? '', description: '', date: REFERENCE_DATE });
  const [errors, setErrors] = useState<Errors>({});
  const [step, setStep] = useState<'form' | 'review' | 'done'>('form');
  const [minor, setMinor] = useState('0');
  const [canCloseConfirmation, setCanCloseConfirmation] = useState(false);
  const confirmed = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (step === 'form') amountRef.current?.focus();
    else stepHeading.current?.focus();
  }, [step]);
  useEffect(() => {
    if (step !== 'done') return;
    // The replacement button can occupy the old confirm button's coordinates.
    // Browsers reset click.detail when the target changes, so detail is unsafe.
    const timer = window.setTimeout(() => setCanCloseConfirmation(true), 500);
    return () => window.clearTimeout(timer);
  }, [step]);
  function change<K extends keyof Draft>(key: K, value: Draft[K]) { setDraft(d => ({ ...d, [key]: value })); setErrors(e => ({ ...e, [key]: undefined })); }
  function review(event: FormEvent) {
    event.preventDefault();
    const next: Errors = {};
    let amount = 0n;
    try { amount = parseBRL(draft.amount); if (amount <= 0n) throw new Error(); }
    catch { next.amount = 'Informe um valor maior que zero, em reais e centavos, dentro do limite suportado.'; }
    try { parseCivilDate(draft.date); if (draft.date > REFERENCE_DATE) throw new Error(); }
    catch { next.date = 'Escolha uma data válida até 14/10/2026, a referência desta amostra.'; }
    if (!accounts.some(a => a.id === draft.accountId)) next.accountId = 'Escolha uma conta da amostra.';
    if (draft.kind === 'transfer' && (!accounts.some(a => a.id === draft.destinationId) || draft.destinationId === draft.accountId)) next.destinationId = 'Escolha uma conta de destino diferente da origem.';
    setErrors(next);
    if (Object.keys(next).length) {
      const first = Object.keys(next)[0];
      window.requestAnimationFrame(() => document.getElementById(`entry-${first}`)?.focus());
      return;
    }
    setMinor(amount.toString()); setStep('review');
  }
  function confirm() { if (confirmed.current) return; confirmed.current = true; setStep('done'); }
  const source = accounts.find(a => a.id === draft.accountId)?.name;
  const destination = accounts.find(a => a.id === draft.destinationId)?.name;
  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}><Dialog.Portal>
    <Dialog.Overlay className="dialog-overlay" />
    <Dialog.Content className="dialog-content composer" onPointerDownOutside={event => {
      // Confirmation shrinks the dialog: a second confirm click may land on
      // the overlay. Keep success visible until an explicit dismissal.
      if (confirmed.current) {
        event.preventDefault();
        event.detail.originalEvent.preventDefault();
        stepHeading.current?.focus();
      }
    }} onOpenAutoFocus={event => {
      opener.current = document.activeElement as HTMLElement | null;
      if (accounts.length) { event.preventDefault(); amountRef.current?.focus(); }
    }} onCloseAutoFocus={event => { event.preventDefault();
      if (opener.current?.isConnected) opener.current.focus();
      else document.getElementById('new-entry-button')?.focus();
    }}>
      <div className="composer-header"><div><span className="eyebrow">SÓ PARA EXPERIMENTAR</span><Dialog.Title>Novo lançamento</Dialog.Title></div><Dialog.Close className="icon-button" aria-label="Fechar novo lançamento"><X size={21} aria-hidden="true" /></Dialog.Close></div>
      <Dialog.Description>Uma demonstração com dados fictícios. Nenhuma informação será gravada.</Dialog.Description>
      {!accounts.length ? <div className="composer-empty"><Wallet size={34} aria-hidden="true" /><h2>Primeiro, uma conta na amostra</h2><p>Este cenário está vazio. Restaure as contas fictícias para experimentar.</p><button className="button primary" onClick={restore}>Restaurar contas da amostra</button></div> : step === 'form' ? <form onSubmit={review} noValidate>
        <div className="entry-types segmented" role="group" aria-label="Tipo de lançamento">{(Object.keys(labels) as Kind[]).map(kind => <button type="button" key={kind} aria-pressed={draft.kind === kind} onClick={() => change('kind', kind)}>{labels[kind]}</button>)}</div>
        <div className="amount-field"><label htmlFor="entry-amount">Valor da {draft.kind === 'income' ? 'receita' : draft.kind === 'transfer' ? 'transferência' : 'despesa'}</label><div><span aria-hidden="true">R$</span><input ref={amountRef} id="entry-amount" type={hidden ? 'password' : 'text'} inputMode="decimal" autoComplete="off" placeholder={hidden ? '••••' : '0,00'} value={draft.amount} onChange={e => change('amount', e.target.value)} aria-invalid={!!errors.amount} aria-describedby={errors.amount ? 'error-amount' : 'amount-help'} /></div><small id="amount-help">Digite em reais, com vírgula para os centavos.</small>{errors.amount && <p className="field-error" id="error-amount">{errors.amount}</p>}</div>
        <div className="form-fields"><label htmlFor="entry-accountId">{draft.kind === 'transfer' ? 'Conta de origem' : 'Conta'}<select id="entry-accountId" value={draft.accountId} onChange={e => change('accountId', e.target.value)} aria-invalid={!!errors.accountId} aria-describedby={errors.accountId ? 'error-account' : undefined}>{accounts.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}</select>{errors.accountId && <span className="field-error" id="error-account">{errors.accountId}</span>}</label>
          {draft.kind === 'transfer' && <label htmlFor="entry-destinationId">Conta de destino<select id="entry-destinationId" value={draft.destinationId} onChange={e => change('destinationId', e.target.value)} aria-invalid={!!errors.destinationId} aria-describedby={errors.destinationId ? 'error-destination' : undefined}>{accounts.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}</select>{errors.destinationId && <span className="field-error" id="error-destination">{errors.destinationId}</span>}</label>}
          <label htmlFor="entry-date">Data<input id="entry-date" type="date" min="1900-01-01" max={REFERENCE_DATE} value={draft.date} onChange={e => change('date', e.target.value)} aria-invalid={!!errors.date} aria-describedby={errors.date ? 'error-date' : 'date-help'} /><span className="field-help" id="date-help">Até a data de referência da demonstração.</span>{errors.date && <span className="field-error" id="error-date">{errors.date}</span>}</label>
          <label htmlFor="entry-description">Descrição <span className="optional">opcional</span><input id="entry-description" maxLength={300} autoComplete="off" placeholder="O que você quer lembrar?" value={draft.description} onChange={e => change('description', e.target.value)} /></label>
        </div>
        {Object.values(errors).some(Boolean) && <p role="alert" className="form-error-summary">Revise os campos indicados para continuar.</p>}
        <div className="composer-footer"><button type="button" className="button secondary" onClick={close}>Cancelar</button><button className="button primary" type="submit">Revisar demonstração <ArrowRight size={18} aria-hidden="true" /></button></div>
      </form> : step === 'review' ? <div className="review-step"><p className="eyebrow">CONFIRA A SIMULAÇÃO</p><h2 ref={stepHeading} tabIndex={-1}>{draft.description.trim() || `${labels[draft.kind]} de demonstração`}</h2><div className="review-value"><Money minor={minor} /></div>
        <dl className="detail-list"><div><dt>Tipo</dt><dd>{labels[draft.kind]}</dd></div><div><dt>{draft.kind === 'transfer' ? 'Origem' : 'Conta'}</dt><dd>{source}</dd></div>{draft.kind === 'transfer' && <div><dt>Destino</dt><dd>{destination}</dd></div>}<div><dt>Data</dt><dd>{civilLabel(draft.date)}</dd></div></dl>
        <p className="callout">Esta simulação não altera os saldos ou o histórico da amostra.</p><div className="composer-footer"><button className="button secondary" onClick={() => setStep('form')}><ArrowLeft size={16} aria-hidden="true" /> Voltar</button><button className="button primary" onClick={confirm}>Confirmar simulação <Check size={17} aria-hidden="true" /></button></div>
      </div> : <div className="confirmation-step" role="status"><span className="confirmation-icon"><CheckCheck size={32} aria-hidden="true" /></span><h2 ref={stepHeading} tabIndex={-1}>Simulação concluída.</h2><p>Nenhum dado foi gravado.</p><p className="small-muted">Você conheceu o caminho de um lançamento. Os valores da amostra continuam iguais.</p><button className="button primary" disabled={!canCloseConfirmation} onClick={close}>Voltar ao meu espaço <ArrowRight size={17} aria-hidden="true" /></button></div>}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
