import { envelope, id, invalid, nullableId, record, text, type Params, type Rpc } from './contracts';

export class OperationError extends Error {
  constructor(public kind: 'input' | 'conflict' | 'stale', message: string) { super(message); }
}
export function readReceipt(value: unknown, request: Params, space: string, operation: string): Params {
  const v = envelope(value, space);
  if (operation === 'card_mutate') {
    if (id(v.request_id) !== request.p_request_id || v.action !== request.p_action || typeof v.replayed !== 'boolean'
      || (request.p_card_id !== null && id(v.card_id) !== request.p_card_id)
      || BigInt(text(v.revision)) !== BigInt(text(request.p_expected_revision)) + 1n) throw invalid();
    id(v.card_id); id(v.operation_id);
    if (['purchase','payment','refund'].includes(String(request.p_action))) id(v.transaction_id);
    if (request.p_action === 'correct') {
      if (id(v.original_transaction_id) !== record(request.p_data).transaction_id) throw invalid();
      id(v.reversal_transaction_id); nullableId(v.transaction_id);
    }
    return v;
  }
  if (v.operation !== operation || id(v.request_id) !== request.p_request_id || typeof v.replayed !== 'boolean') throw invalid();
  if (operation === 'movement_correct') {
    if (id(v.original_entry_id) !== request.p_entry_id) throw invalid();
    id(v.reversal_entry_id); nullableId(v.replacement_entry_id); return v;
  }
  for (const key of ['account_id', 'entry_id', 'category_id', 'classification_id']) nullableId(v[key]);
  if (operation === 'movement_post' || operation === 'movement_classify') {
    id(v.entry_id);
    if (operation === 'movement_classify' && v.entry_id !== request.p_entry_id) throw invalid();
    if (operation === 'movement_classify' || request.p_kind !== 'transfer') {
      id(v.classification_id); if (!/^[1-9][0-9]*$/.test(text(v.revision))) throw invalid();
    } else if (v.classification_id !== null || v.revision !== null) throw invalid();
    if (v.account_id !== null || v.category_id !== null) throw invalid();
  } else {
    id(v.category_id);
    if (v.account_id !== null || v.entry_id !== null || v.classification_id !== null || v.revision !== null
      || (operation === 'category_archive' && v.category_id !== request.p_category_id)) throw invalid();
  }
  return v;
}
export async function runOperation(rpc: Rpc, method: string, operation: string, request: Params, space: string, signal: AbortSignal) {
  async function post() {
    try { return readReceipt(await rpc(method, request, signal), request, space, operation); }
    catch (error) {
      const e = typeof error === 'object' && error ? error as Params : {};
      if (e.details === 'IDEMPOTENCY_CONFLICT') throw new OperationError('conflict', 'Este pedido já foi usado com outros dados. Confira os registros antes de iniciar outro pedido.');
      if (e.details === 'CLASSIFICATION_CONFLICT') throw new OperationError('stale', 'A categoria foi alterada em outra aba. Feche e consulte a revisão atual antes de decidir novamente.');
      if (e.details === 'ALREADY_CORRECTED') throw new OperationError('stale', 'Este registro já foi corrigido. Feche e consulte os vínculos atuais; não repetiremos a compensação.');
      if (operation === 'card_mutate') {
        if (e.details === 'CARD_REVISION_CONFLICT') throw new OperationError('stale', 'Este cartão mudou em outra operação. Feche, atualize e revise os efeitos novamente.');
        if (['INVALID_INPUT','RESOURCE_NOT_AVAILABLE','PAYMENT_EXCEEDS_OUTSTANDING','REFUND_EXCEEDS_PURCHASE','REFUND_DEPENDENCY_CONFLICT'].includes(String(e.details)))
          throw new OperationError('input', e.details === 'REFUND_DEPENDENCY_CONFLICT' ? 'A correção conflita com um estorno vinculado. Revise o histórico; nenhuma parte foi gravada.' : 'O banco recusou esta operação. Confira valor, datas, fatura e vínculos antes de revisar.');
      }
      throw error;
    }
  }
  try { return await post(); }
  catch (error) {
    if (error instanceof OperationError) throw error;
    // Full server replay validates the payload; no payload-less receipt lookup.
    if (operation === 'card_mutate') return await post();
    const lookup = record(await rpc(operation === 'movement_correct' ? 'get_personal_correction_receipt' : 'get_personal_operation_receipt', operation === 'movement_correct' ? { p_request_id: request.p_request_id } : { p_operation: operation, p_request_id: request.p_request_id }, signal));
    if (lookup.version !== 1) throw invalid();
    // Receipt IDs alone never validate the request payload. Server replay does.
    if (lookup.state === 'found') return await post();
    if (lookup.state !== 'not_found') throw invalid();
    const e = typeof error === 'object' && error ? error as Params : {};
    if (['INVALID_INPUT', 'RESOURCE_NOT_AVAILABLE', 'CATEGORY_EXISTS', 'NOT_APPLICABLE'].includes(String(e.details))) {
      const context = record(await rpc('get_personal_onboarding_context', {}, signal));
      if (context.version === 1 && context.state === 'ready' && context.space_id === space)
        throw new OperationError('input', e.details === 'CATEGORY_EXISTS' ? 'Já existe uma categoria com esse nome e tipo, inclusive entre as arquivadas.' : 'O banco recusou os campos. Atualize as opções e revise os dados.');
    }
    throw error;
  }
}
