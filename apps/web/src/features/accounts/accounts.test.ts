import { expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AccountConflictError, AccountInputError, prepareAccount, readAccountResult, type AccountRequest } from './contracts';
import { submitAccount } from './submit-account';

const space = '10000000-0000-4000-8000-000000000001';
const account = '20000000-0000-4000-8000-000000000001';
const entry = '30000000-0000-4000-8000-000000000001';
const request: AccountRequest = { p_request_id: '40000000-0000-4000-8000-000000000001', p_name: 'Conta fictícia', p_opening_amount_minor: '1', p_opening_on: '2020-01-02' };
const receipt = { version: 1, operation: 'account_create', request_id: request.p_request_id, space_id: space,
  account_id: account, entry_id: entry, category_id: null, classification_id: null, revision: null, replayed: false };
const found = { version: 1, state: 'found', result: receipt };
const absent = { version: 1, state: 'not_found' };
function clientFor(responses: unknown[]) {
  const rpc = vi.fn().mockImplementation(() => ({ abortSignal: () => {
    if (!responses.length) throw new Error('Chamada inesperada');
    return Promise.resolve(responses.shift());
  } }));
  return { client: { rpc } as unknown as SupabaseClient, rpc };
}
const ok = (data: unknown) => ({ data, error: null });

it('valida dinheiro exato, datas civis e normalização sem conversão flutuante', () => {
  expect(prepareAccount(' Conta fictícia ', '9.000.000.000.000,00', '2020-02-29', '2026-10-15')).toEqual({
    p_name: 'Conta fictícia', p_opening_amount_minor: '900000000000000', p_opening_on: '2020-02-29',
  });
  expect(prepareAccount('Zero', '0,00', '2020-01-01', '2026-10-15').p_opening_amount_minor).toBe('0');
  for (const [name, amount, date] of [[' ', '0,00', '2020-01-01'], ['Conta', '-0,01', '2020-01-01'],
    ['Conta', '9.000.000.000.000,01', '2020-01-01'], ['Conta', '1,00', '2021-02-29'], ['Conta', '1,00', '9999-12-31']])
    expect(() => prepareAccount(name!, amount!, date!, '2026-10-15')).toThrow();
});
it('datas seguem o corte do servidor mesmo se o relógio do PC divergir', () => {
  expect(prepareAccount('Conta', '0,00', '2020-01-02', '2020-01-02').p_opening_on).toBe('2020-01-02');
  expect(() => prepareAccount('Conta', '0,00', '2020-01-03', '2020-01-02')).toThrow('referência');
});

it('recusa recibos de outro pedido/espaço e abertura incompatível com zero', () => {
  expect(readAccountResult(receipt, request, space)).toEqual({ account_id: account, entry_id: entry });
  for (const override of [{ space_id: account }, { request_id: account }, { entry_id: null },
    { version: 2 }, { operation: 'movement_post' }, { revision: 1 }, { category_id: account }])
    expect(() => readAccountResult({ ...receipt, ...override }, request, space)).toThrow();
  expect(() => readAccountResult(receipt, { ...request, p_opening_amount_minor: '0' }, space)).toThrow();
});

it('recupera um COMMIT anterior somente após replay validar o mesmo pedido zero ou positivo', async () => {
  for (const zero of [true, false]) {
    const original = { ...request, p_opening_amount_minor: zero ? '0' : request.p_opening_amount_minor };
    const result = { ...receipt, entry_id: zero ? null : entry, replayed: true };
    const { client, rpc } = clientFor([ok({ ...found, result }), ok(result)]);
    expect(await submitAccount(client, original, space, new AbortController().signal)).toEqual({ account_id: account, entry_id: result.entry_id });
    expect(rpc.mock.calls).toEqual([['get_personal_operation_receipt', { p_operation: 'account_create', p_request_id: request.p_request_id }], ['create_personal_asset_account', original]]);
  }
});

it('resposta perdida é reconciliada, mantendo o mesmo UUID', async () => {
  const { client, rpc } = clientFor([ok(absent), { data: null, error: { code: '', message: 'Rede' } }, ok(found), ok({ ...receipt, replayed: true })]);
  await submitAccount(client, request, space, new AbortController().signal);
  expect(rpc.mock.calls.map(c => c[0])).toEqual(['get_personal_operation_receipt', 'create_personal_asset_account', 'get_personal_operation_receipt', 'create_personal_asset_account']);
  expect(rpc.mock.calls[1]![1]).toEqual(request);
  expect(rpc.mock.calls[3]![1]).toEqual(request);
});
it('conflito explícito não vira sucesso ao encontrar recibo de outro conteúdo', async () => {
  const { client, rpc } = clientFor([ok(absent), { data: null, error: { code: '23505', details: 'IDEMPOTENCY_CONFLICT' } }, ok(found)]);
  await expect(submitAccount(client, request, space, new AbortController().signal)).rejects.toBeInstanceOf(AccountConflictError);
  expect(rpc).toHaveBeenCalledTimes(2);
});

it('revalida recibo já encontrado com o payload completo antes de confirmar', async () => {
  for (const change of [{ p_name: 'Outra fictícia' }, { p_opening_amount_minor: '2' }, { p_opening_on: '2020-01-03' }]) {
    const changed = { ...request, ...change };
    const { client, rpc } = clientFor([ok(found), { data: null, error: { code: '23505', details: 'IDEMPOTENCY_CONFLICT' } }]);
    await expect(submitAccount(client, changed, space, new AbortController().signal)).rejects.toBeInstanceOf(AccountConflictError);
    expect(rpc.mock.calls[1]).toEqual(['create_personal_asset_account', changed]);
  }
});

it('revalida payload quando erro de transporte oculta conflito e consulta posterior encontra recibo', async () => {
  const { client, rpc } = clientFor([ok(absent), { data: null, error: { code: '', message: 'Rede' } }, ok(found),
    { data: null, error: { code: '23505', details: 'IDEMPOTENCY_CONFLICT' } }]);
  await expect(submitAccount(client, request, space, new AbortController().signal)).rejects.toBeInstanceOf(AccountConflictError);
  expect(rpc.mock.calls[1]).toEqual(['create_personal_asset_account', request]);
  expect(rpc.mock.calls[3]).toEqual(['create_personal_asset_account', request]);
});

it('recibo encontrado com replay indisponível conserva incerteza sem loop ou confirmação', async () => {
  const offline = { data: null, error: { code: '', message: 'Rede' } };
  const { client, rpc } = clientFor([ok(found), offline, ok(found), offline]);
  await expect(submitAccount(client, request, space, new AbortController().signal)).rejects.toThrow('pendente');
  expect(rpc).toHaveBeenCalledTimes(4);
  expect(rpc.mock.calls[1]).toEqual(['create_personal_asset_account', request]);
  expect(rpc.mock.calls[3]).toEqual(['create_personal_asset_account', request]);
});

it('só permite corrigir campos com rejeição definitiva, recibo ausente e mesmo contexto', async () => {
  for (const valid of [true, false]) {
    const { client } = clientFor([ok(absent), { data: null, error: { code: '22023', details: 'INVALID_INPUT' } }, ok(absent),
      ok({ version: 1, state: 'ready', space_id: valid ? space : account, first_asset_account_id: account, opening_entry_id: null })]);
    const result = submitAccount(client, request, space, new AbortController().signal);
    if (valid) await expect(result).rejects.toBeInstanceOf(AccountInputError);
    else await expect(result).rejects.not.toBeInstanceOf(AccountInputError);
  }
});

it('falha de consulta de recibo ou recibo incompatível impede postagem cega', async () => {
  for (const result of [{ data: null, error: { code: 'offline' } }, ok({ ...found, result: { ...receipt, space_id: account } })]) {
    const { client, rpc } = clientFor([result]);
    await expect(submitAccount(client, request, space, new AbortController().signal)).rejects.toBeDefined();
    expect(rpc).toHaveBeenCalledTimes(1);
  }
});
