import type { SupabaseClient } from '@supabase/supabase-js';
import { readContext } from '../../auth/contracts';
import { AccountConflictError, AccountInputError, readAccountLookup, readAccountResult, type AccountRequest } from './contracts';

// The same in-memory request survives uncertain responses; no browser persistence.
export async function submitAccount(client: SupabaseClient, request: AccountRequest, space: string, signal: AbortSignal) {
  const requestSignal = () => AbortSignal.any([signal, AbortSignal.timeout(15000)]);
  async function lookup() {
    const response = await client.rpc('get_personal_operation_receipt', { p_operation: 'account_create', p_request_id: request.p_request_id }).abortSignal(requestSignal());
    if (response.error) throw response.error;
    return readAccountLookup(response.data, request, space);
  }
  const before = await lookup();
  if (before) return before;
  const response = await client.rpc('create_personal_asset_account', request).abortSignal(requestSignal());
  if (!response.error) return readAccountResult(response.data, request, space);
  // A receipt for this UUID does not override an explicit payload mismatch.
  if (response.error.code === '23505' && response.error.details === 'IDEMPOTENCY_CONFLICT') throw new AccountConflictError();
  const after = await lookup();
  if (after) return after;
  if (response.error.code === '22023' && response.error.details === 'INVALID_INPUT') {
    const response = await client.rpc('get_personal_onboarding_context').abortSignal(requestSignal());
    if (!response.error) {
      const context = readContext(response.data);
      if (context.state === 'ready' && context.space_id === space) throw new AccountInputError();
    }
  }
  throw new Error('Resultado pendente de confirmação.');
}
