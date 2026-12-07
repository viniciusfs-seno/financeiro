import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { OperationError, runOperation } from './operation';
import type { Params, Rpc } from './contracts';
import {useOperationProtection} from '../../pwa/protection';

interface Props {
  title: string; rpc: Rpc; space: string; method: string; operation: string;
  form: (review: (fields: Params) => void) => ReactNode;
  review: (fields: Params) => ReactNode;
  prepareReview?: (fields: Params, signal: AbortSignal) => Promise<ReactNode>;
  after?: (result: Params) => Promise<void>;
  // Keeps the confirm button disabled, e.g. until the person acknowledges a possible duplicate.
  blocked?: boolean; preparing?: string;
  // Opens straight at the review with these fields, e.g. from the quick entry.
  initial?: Params;
  close: (confirmed: boolean) => void; signOut: () => void; restoreFocus: () => void;
}
export function OperationDialog({ title, rpc, space, method, operation, form, review, prepareReview, after, close, signOut, restoreFocus, initial, blocked = false, preparing = 'Conferindo calendário e efeitos no banco…' }: Props) {
  const [request, setRequest] = useState<Params | null>(() => initial ? { ...initial, p_request_id: crypto.randomUUID() } : null), [receipt, setReceipt] = useState<Params | null>(null);
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [terminal, setTerminal] = useState(false);
  const [error, setError] = useState(''), [readFailed, setReadFailed] = useState(false), [dismiss, setDismiss] = useState(false);
  const [prepared, setPrepared] = useState<{ request: Params; node: ReactNode; error: boolean } | null>(null);
  const [reviewAttempt, setReviewAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null), pending = useRef(false), controller = useRef<AbortController | null>(null);
  useEffect(() => { const c = new AbortController(); controller.current = c; return () => { c.abort(); controller.current = null; }; }, []);
  useEffect(() => { if (!receipt) return; const timer = setTimeout(() => setDismiss(true), 500); return () => clearTimeout(timer); }, [receipt]);
  // Focus before paint: a delayed frame can steal focus while WebKit inserts text.
  useLayoutEffect(() => { heading.current?.focus(); }, [request]);
  useEffect(() => {
    if (!request || !prepareReview) return;
    const abort = new AbortController(); let active = true;
    void prepareReview(request, abort.signal).then(node => { if (active) setPrepared({ request, node, error:false }); })
      .catch(() => { if (active) setPrepared({ request, node:null, error:true }); });
    return () => { active = false; abort.abort(); };
  }, [request, prepareReview, reviewAttempt]);
  const reviewReady = !prepareReview || (prepared?.request === request && !prepared.error);
  const focus = () => requestAnimationFrame(() => heading.current?.focus());
  async function read(result: Params, signal: AbortSignal) {
    try { await after?.(result); if (!signal.aborted) setReadFailed(false); }
    catch { if (!signal.aborted) setReadFailed(true); }
  }
  async function confirm() {
    const signal = controller.current?.signal; if (!request || !signal || pending.current || !reviewReady || blocked) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const result = await runOperation(rpc, method, operation, request, space, signal);
      if (signal.aborted) return; setReceipt(result); setUncertain(false); focus(); await read(result, signal);
    } catch (error) {
      if (signal.aborted) return;
      const known = error instanceof OperationError;
      setUncertain(!known || error.kind !== 'input'); setTerminal(known && error.kind !== 'input');
      setError(known ? error.message : 'Não conseguimos confirmar o resultado. Verifique e tente novamente com o mesmo pedido. Nenhum novo identificador será criado.'); focus();
    } finally { pending.current = false; if (!signal.aborted) setBusy(false); }
  }
  async function retryRead() {
    const signal = controller.current?.signal; if (!receipt || !signal || pending.current) return;
    pending.current = true; setBusy(true); try { await read(receipt, signal); }
    finally { pending.current = false; if (!signal.aborted) setBusy(false); }
  }
  const locked = busy || uncertain || (!!receipt && !dismiss);
  useOperationProtection(busy || uncertain);
  return <Dialog.Root open onOpenChange={open => { if (!open && !locked) close(!!receipt); }}><Dialog.Portal><Dialog.Overlay className="dialog-overlay" />
    <Dialog.Content className="dialog-content composer account-composer ledger-composer" onOpenAutoFocus={e => { e.preventDefault(); heading.current?.focus(); }} onCloseAutoFocus={e => { e.preventDefault(); restoreFocus(); }} onPointerDownOutside={e => e.preventDefault()} onEscapeKeyDown={e => { if (locked) e.preventDefault(); }}>
      <div className="composer-header"><span className="eyebrow">SEU ESPAÇO</span><Dialog.Title asChild><h2 tabIndex={-1} ref={heading}>{receipt ? 'Pronto, salvo.' : request ? 'Confira antes de confirmar.' : title}</h2></Dialog.Title><Dialog.Description>Você revisa antes de gravar.</Dialog.Description><button className="icon-button account-close" aria-label="Fechar operação" disabled={locked} onClick={() => close(!!receipt)}><X aria-hidden="true" /></button></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {request ? <>{review(request)}{prepareReview && !receipt && (!reviewReady ? <div>{prepared?.request === request && prepared.error ? <><p role="alert">Não foi possível validar os efeitos. Atualize o cartão se houve outra operação.</p><button className="button secondary" onClick={() => { setPrepared(null); setReviewAttempt(v => v + 1); }}>Recarregar revisão</button></> : <p role="status">{preparing}</p>}</div> : prepared?.node)}{receipt ? <><p role="status">O Financeiro confirmou a gravação.</p><details><summary>Comprovante</summary><p className="receipt-id">Pedido: {String(receipt.request_id)}</p>{!!receipt.entry_id && <p className="receipt-id">Lançamento: {String(receipt.entry_id)}</p>}{!!receipt.category_id && <p className="receipt-id">Categoria: {String(receipt.category_id)}</p>}{!!receipt.reversal_entry_id && <><p className="receipt-id">Compensação: {String(receipt.reversal_entry_id)}</p><p className="receipt-id">Substituto: {receipt.replacement_entry_id ? String(receipt.replacement_entry_id) : 'Sem substituto'}</p></>}</details>
        {readFailed && <p role="alert" className="form-error">Pronto, salvo, mas a consulta não pôde ser atualizada. Não é necessário gravar novamente.</p>}
        <div className="access-actions">{readFailed && <button className="button primary" disabled={busy} onClick={() => void retryRead()}>Atualizar informações</button>}<button className="button secondary" disabled={busy || !dismiss} onClick={() => close(true)}>Conferir registros</button></div>
      </> : <><div className="access-actions">{!terminal && <button className="button primary" disabled={busy || !reviewReady || blocked} onClick={() => void confirm()}>{busy ? 'Verificando…' : uncertain ? 'Tentar de novo' : 'Confirmar registro'}</button>}<button className="button secondary" disabled={busy || uncertain} onClick={() => { setRequest(null); setError(''); }}>Voltar e revisar</button></div><p className="onboarding-note">Fechar ou recarregar após enviar não garante cancelamento. Confira os registros antes de iniciar outro pedido.</p>{uncertain && <button className="text-button" disabled={busy} onClick={() => close(false)}>Fechar e conferir registros</button>}</>}
      </> : form(fields => { setRequest({ ...fields, p_request_id: crypto.randomUUID() }); setError(''); })}
      <button className="text-button account-signout" onClick={signOut}>Sair desta sessão</button>
    </Dialog.Content></Dialog.Portal></Dialog.Root>;
}
