import { expect, it, vi } from 'vitest';
import { movement, readCategories, readMovements, type Params, type Rpc } from './contracts';
import { OperationError, readReceipt, runOperation } from './operation';

const space = '10000000-0000-4000-8000-000000000001', entry = '20000000-0000-4000-8000-000000000001';
const a = '30000000-0000-4000-8000-000000000001', b = '30000000-0000-4000-8000-000000000002';
const line = '40000000-0000-4000-8000-000000000001', other = '40000000-0000-4000-8000-000000000002';
const request = { p_request_id: '50000000-0000-4000-8000-000000000001', p_kind: 'expense', p_amount_minor: '3500' };
const item = { id: entry, space_id: space, kind: 'expense', effective_on: '2020-01-02', description: 'Fictício', origin: 'manual', created_at: '2020-01-02T00:00:00Z', created_by: a,
  amount_minor: '3500', lines: [{ id: line, account_id: a, account_name: 'Despesa', account_kind: 'expense', amount_minor: '3500', archived_at: null },
    { id: other, account_id: b, account_name: 'Conta', account_kind: 'asset', amount_minor: '-3500', archived_at: null }],
  classifiable: true, line_id: line, category_id: null, category_name: null, category_archived_at: null, revision: '1', corrections: [] };
const result = { version: 1, space_id: space, request_id: request.p_request_id, operation: 'movement_post', replayed: true, account_id: null, entry_id: entry, category_id: null, classification_id: line, revision: '1' };
const signal = () => new AbortController().signal;
function api(values: unknown[]) { const rpc = vi.fn<Rpc>(async () => { const value = values.shift(); if (value instanceof Error || (value && typeof value === 'object' && 'details' in value)) throw value; return value; }); return { rpc, spy: rpc }; }

it('valida todas as linhas, espaços e dinheiro textual antes de renderizar', () => {
  expect(movement(item, space).amount_minor).toBe('3500');
  for (const override of [{ amount_minor: 3500 }, { space_id: a }, { revision: 1 }, { lines: [item.lines[0]] }, { lines: [{ ...item.lines[0], amount_minor: '3499' }, item.lines[1]] }])
    expect(() => movement({ ...item, ...override }, space)).toThrow();
  expect(() => readMovements({ version: 1, space_id: space, items: [item, item], next_cursor: null }, space)).toThrow();
});
it('mantém centavos acima do inteiro seguro sem tolerar números JSON', () => {
  const huge = '9900000000000001';
  expect(movement({ ...item, amount_minor: huge, lines: [{ ...item.lines[0], amount_minor: huge }, { ...item.lines[1], amount_minor: '-' + huge }] }, space).amount_minor).toBe(huge);
  expect(() => readCategories({ version: 1, space_id: a, items: [], next_cursor: null }, space)).toThrow();
});
it('recibo encontrado após transporte exige replay com payload idêntico', async () => {
  const { rpc, spy } = api([new Error('Offline'), { version: 1, state: 'found', result }, result]);
  expect(await runOperation(rpc, 'post_personal_movement', 'movement_post', request, space, signal())).toEqual(result);
  expect(spy.mock.calls.map(c => c[0])).toEqual(['post_personal_movement', 'get_personal_operation_receipt', 'post_personal_movement']);
  expect(spy.mock.calls[0]?.[1]).toEqual(request); expect(spy.mock.calls[2]?.[1]).toEqual(request);
});
it('conflito oculto e comparação indisponível não viram sucesso por recibo', async () => {
  for (const error of [new Error('Offline'), { details: 'IDEMPOTENCY_CONFLICT' }]) {
    const { rpc, spy } = api([new Error('Offline'), { version: 1, state: 'found', result }, error]);
    await expect(runOperation(rpc, 'post_personal_movement', 'movement_post', request, space, signal())).rejects.toBeDefined();
    expect(spy).toHaveBeenCalledTimes(3);
  }
});
it('revisão só é liberada após rejeição definitiva, recibo ausente e contexto próprio', async () => {
  for (const own of [true, false]) {
    const { rpc } = api([{ details: 'INVALID_INPUT' }, { version: 1, state: 'not_found' }, { version: 1, state: 'ready', space_id: own ? space : a }]);
    const pending = runOperation(rpc, 'post_personal_movement', 'movement_post', request, space, signal());
    if (own) await expect(pending).rejects.toMatchObject({ kind: 'input' }); else await expect(pending).rejects.not.toBeInstanceOf(OperationError);
  }
});
it('CAS e original já corrigido exigem nova consulta, sem criar outro UUID', async () => {
  for (const details of ['CLASSIFICATION_CONFLICT', 'ALREADY_CORRECTED', 'IDEMPOTENCY_CONFLICT']) {
    const { rpc, spy } = api([{ details }]);
    await expect(runOperation(rpc, 'classify_personal_movement', 'movement_classify', request, space, signal())).rejects.toBeInstanceOf(OperationError);
    expect(spy).toHaveBeenCalledOnce();
  }
});
it('comprovante de correção confirma original e IDs próprios, sem confiar em um saldo', () => {
  const r: Params = { version: 1, operation: 'movement_correct', space_id: space, request_id: request.p_request_id, original_entry_id: entry, reversal_entry_id: a, replacement_entry_id: b, replayed: false };
  expect(readReceipt(r, { ...request, p_entry_id: entry }, space, 'movement_correct')).toEqual(r);
  expect(() => readReceipt(r, { ...request, p_entry_id: b }, space, 'movement_correct')).toThrow();
});
