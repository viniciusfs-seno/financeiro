import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { OperationError, runOperation } from './operation';
import type { Params, Rpc } from './contracts';

interface Props {
  title: string; rpc: Rpc; space: string; method: string; operation: string;
  form: (review: (fields: Params) => void) => ReactNode;
  review: (fields: Params) => ReactNode;
  after?: (result: Params) => Promise<void>;
  close: (confirmed: boolean) => void; signOut: () => void; restoreFocus: () => void;
}
export function OperationDialog({ title, rpc, space, method, operation, form, review, after, close, signOut, restoreFocus }: Props) {
  const [request, setRequest] = useState<Params | null>(null), [receipt, setReceipt] = useState<Params | null>(null);
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [terminal, setTerminal] = useState(false);
  const [error, setError] = useState(''), [readFailed, setReadFailed] = useState(false), [dismiss, setDismiss] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null), pending = useRef(false), controller = useRef<AbortController | null>(null);
  useEffect(() => { const c = new AbortController(); controller.current = c; return () => { c.abort(); controller.current = null; }; }, []);
  useEffect(() => { if (!receipt) return; const timer = setTimeout(() => setDismiss(true), 500); return () => clearTimeout(timer); }, [receipt]);
  useEffect(() => { const frame = requestAnimationFrame(() => heading.current?.focus()); return () => cancelAnimationFrame(frame); }, [request]);
  const focus = () => requestAnimationFrame(() => heading.current?.focus());
  async function read(result: Params, signal: AbortSignal) {
    try { await after?.(result); if (!signal.aborted) setReadFailed(false); }
    catch { if (!signal.aborted) setReadFailed(true); }
  }
  async function confirm() {
    const signal = controller.current?.signal; if (!request || !signal || pending.current) return;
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
  return <Dialog.Root open onOpenChange={open => { if (!open && !locked) close(!!receipt); }}><Dialog.Portal><Dialog.Overlay className="dialog-overlay" />
    <Dialog.Content className="dialog-content composer account-composer ledger-composer" onOpenAutoFocus={e => { e.preventDefault(); heading.current?.focus(); }} onCloseAutoFocus={e => { e.preventDefault(); restoreFocus(); }} onPointerDownOutside={e => e.preventDefault()} onEscapeKeyDown={e => { if (locked) e.preventDefault(); }}>
      <div className="composer-header"><span className="eyebrow">SEU ESPAÇO · AMBIENTE LOCAL</span><Dialog.Title asChild><h2 tabIndex={-1} ref={heading}>{receipt ? 'Registro confirmado.' : request ? 'Confira antes de confirmar.' : title}</h2></Dialog.Title><Dialog.Description>Somente dados fictícios. Você revisa antes de gravar.</Dialog.Description><button className="icon-button account-close" aria-label="Fechar operação" disabled={locked} onClick={() => close(!!receipt)}><X aria-hidden="true" /></button></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {request ? <>{review(request)}{receipt ? <><p role="status">Gravação confirmada pelo banco.</p><details><summary>Comprovante</summary><p className="receipt-id">Pedido: {String(receipt.request_id)}</p>{!!receipt.entry_id && <p className="receipt-id">Lançamento: {String(receipt.entry_id)}</p>}{!!receipt.category_id && <p className="receipt-id">Categoria: {String(receipt.category_id)}</p>}{!!receipt.reversal_entry_id && <><p className="receipt-id">Compensação: {String(receipt.reversal_entry_id)}</p><p className="receipt-id">Substituto: {receipt.replacement_entry_id ? String(receipt.replacement_entry_id) : 'Sem substituto'}</p></>}</details>
        {readFailed && <p role="alert" className="form-error">Registro confirmado, mas a consulta não pôde ser atualizada. Não é necessário gravar novamente.</p>}
        <div className="access-actions">{readFailed && <button className="button primary" disabled={busy} onClick={() => void retryRead()}>Atualizar informações</button>}<button className="button secondary" disabled={busy || !dismiss} onClick={() => close(true)}>Conferir registros</button></div>
      </> : <><div className="access-actions">{!terminal && <button className="button primary" disabled={busy} onClick={() => void confirm()}>{busy ? 'Verificando…' : uncertain ? 'Verificar e tentar novamente' : 'Confirmar registro'}</button>}<button className="button secondary" disabled={busy || uncertain} onClick={() => { setRequest(null); setError(''); focus(); }}>Voltar e revisar</button></div><p className="onboarding-note">Fechar ou recarregar após enviar não garante cancelamento. Confira os registros antes de iniciar outro pedido.</p>{uncertain && <button className="text-button" disabled={busy} onClick={() => close(false)}>Fechar e conferir registros</button>}</>}
      </> : form(fields => { setRequest({ ...fields, p_request_id: crypto.randomUUID() }); setError(''); })}
      <button className="text-button account-signout" onClick={signOut}>Sair desta sessão</button>
    </Dialog.Content></Dialog.Portal></Dialog.Root>;
}
