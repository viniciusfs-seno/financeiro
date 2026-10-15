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
  async function post() {
    const response = await client.rpc('create_personal_asset_account', request).abortSignal(requestSignal());
    if (response.error?.code === '23505' && response.error.details === 'IDEMPOTENCY_CONFLICT') throw new AccountConflictError();
    return response;
  }
  // Receipt IDs do not prove payload equality. Even an existing receipt requires
  // the RPC's authorized comparison of the complete, unchanged request.
  await lookup();
  const response = await post();
  if (!response.error) return readAccountResult(response.data, request, space);
  const after = await lookup();
  if (after) {
    // One bounded replay can recover a lost response, but never trust a
    // payload-less receipt if this comparison is also unavailable.
    const replay = await post();
    if (!replay.error) return readAccountResult(replay.data, request, space);
    throw new Error('Resultado pendente de confirmação.');
  }
  if (response.error.code === '22023' && response.error.details === 'INVALID_INPUT') {
    const response = await client.rpc('get_personal_onboarding_context').abortSignal(requestSignal());
    if (!response.error) {
      const context = readContext(response.data);
      if (context.state === 'ready' && context.space_id === space) throw new AccountInputError();
    }
  }
  throw new Error('Resultado pendente de confirmação.');
}
