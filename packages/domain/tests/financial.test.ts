import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBRL, formatBRL, splitInstallments, addMonthsClamped, dateInMonth, parseCivilDate, toCivilDate,
  createEvent, assertBalanced, aggregateBalance, addEventOnce,
  type Account, type JournalEvent,
} from '../src/index.ts';

const bank: Account = { id: 'bank', kind: 'asset', name: 'Conta principal' };
const saving: Account = { id: 'saving', kind: 'asset', name: 'Poupança' };
const card: Account = { id: 'card', kind: 'liability', name: 'Cartão' };
const salary: Account = { id: 'salary', kind: 'income', name: 'Salário' };
const food: Account = { id: 'food', kind: 'expense', name: 'Alimentação' };
const equity: Account = { id: 'equity', kind: 'equity', name: 'Abertura' };
const opts = (kind: Parameters<typeof createEvent>[0]['kind'], debitAccount: Account, creditAccount: Account, amountMinor: bigint, idempotencyKey: string) =>
  createEvent({ kind, debitAccount, creditAccount, amountMinor, occurredOn: '2026-10-14', description: 'Teste', idempotencyKey });

test('T01: transferência entre contas próprias conserva patrimônio e não gera receita', () => {
  const opening = opts('opening', bank, equity, 100000n, 'open:1');
  const transfer = opts('transfer', saving, bank, 10000n, 'transfer:1');
  assertBalanced(transfer);
  const ledger = [opening, transfer];
  assert.equal(aggregateBalance(bank, ledger), 90000n);
  assert.equal(aggregateBalance(saving, ledger), 10000n);
  assert.equal(aggregateBalance(bank, ledger) + aggregateBalance(saving, ledger), 100000n);
  assert.equal(aggregateBalance(salary, ledger), 0n);
});

test('T02: R$ 100 em três parcelas soma 100, com primeira parcela ajustada', () => {
  assert.deepEqual(splitInstallments(10000n, 3), [3334n, 3333n, 3333n]);
  assert.equal(splitInstallments(10000n, 3).reduce((a, b) => a + b, 0n), 10000n);
  assert.throws(() => splitInstallments(1n, 3));
});

test('T03 + T04: compra no crédito não mexe no caixa; pagamento parcial não repete consumo', () => {
  const ledger = [
    opts('opening', bank, equity, 100000n, 'o'),
    opts('card_purchase', food, card, 30000n, 'p'),
  ];
  assert.equal(aggregateBalance(bank, ledger), 100000n);
  assert.equal(aggregateBalance(food, ledger), 30000n);
  assert.equal(aggregateBalance(card, ledger), 30000n);
  ledger.push(opts('card_payment', card, bank, 15000n, 'pay'));
  assert.equal(aggregateBalance(bank, ledger), 85000n);
  assert.equal(aggregateBalance(card, ledger), 15000n);
  assert.equal(aggregateBalance(food, ledger), 30000n);
});

test('Saldo inicial não é receita, despesas à vista reduzem caixa', () => {
  const ledger = [opts('opening', bank, equity, 100000n, 'o'), opts('expense', food, bank, 3500n, 'e')];
  assert.equal(aggregateBalance(bank, ledger), 96500n);
  assert.equal(aggregateBalance(food, ledger), 3500n);
  assert.equal(aggregateBalance(salary, ledger), 0n);
});

test('Dinheiro BRL não passa por ponto flutuante', () => {
  assert.equal(parseBRL('R$ 1.234,56'), 123456n);
  assert.equal(parseBRL('-0,01'), -1n);
  assert.equal(parseBRL('35'), 3500n);
  assert.equal(formatBRL(-123456n), '-R$ 1.234,56');
  assert.equal(parseBRL(formatBRL(-123456n)), -123456n);
  for (const invalid of ['1.2', '12,345', 'abc', '1e6', '1,2,3']) assert.throws(() => parseBRL(invalid));
});

test('T14: calendário civil trata fevereiro e ano bissexto sem timezone local', () => {
  assert.equal(addMonthsClamped('2025-01-31', 1), '2025-02-28');
  assert.equal(addMonthsClamped('2024-01-31', 1), '2024-02-29');
  assert.equal(dateInMonth(2026, 2, 31), '2026-02-28');
  assert.throws(() => parseCivilDate('2025-02-29'));
});

test('Evento inválido é recusado antes de chegar ao banco', () => {
  assert.throws(() => opts('expense', bank, food, 1000n, 'wrong'));
  assert.throws(() => opts('transfer', bank, bank, 1000n, 'same'));
  assert.throws(() => opts('expense', food, bank, 0n, 'zero'));
  assert.throws(() => opts('expense', food, bank, -10n, 'negative'));
  const valid = opts('expense', food, bank, 100n, 'good');
  const broken: JournalEvent = { ...valid, lines: [{ accountId: 'food', debitMinor: 100n }, { accountId: 'bank', debitMinor: -99n }] };
  assert.throws(() => assertBalanced(broken));
});

test('T11: mesma chave é idempotente e conflito de payload não passa', () => {
  const first = opts('expense', food, bank, 500n, 'evt-1');
  const once = addEventOnce([], first);
  assert.equal(addEventOnce(once, first).length, 1);
  assert.throws(() => addEventOnce(once, opts('expense', food, bank, 600n, 'evt-1')));
});

test('Calendário não produz datas fora do contrato 1900–9999', () => {
  assert.throws(() => addMonthsClamped('9999-12-31', 1));
  assert.throws(() => addMonthsClamped('1900-01-01', -1));
  assert.throws(() => toCivilDate(new Date(NaN)));
  assert.equal(addMonthsClamped('1900-01-31', 0), '1900-01-31');
});

test('Chave idempotente usa a normalização da RPC (espaço ASCII nas extremidades)', () => {
  assert.throws(() => opts('expense', food, bank, 1n, '   '));
  const first = opts('expense', food, bank, 1n, ' evt ');
  assert.equal(first.idempotencyKey, 'evt');
  assert.equal(addEventOnce([first], opts('expense', food, bank, 1n, 'evt')).length, 1);
  assert.equal(opts('expense', food, bank, 1n, '\tevt\t').idempotencyKey, '\tevt\t');
});

test('Limites monetários e centavos não perdem precisão', () => {
  const maximum = 900_000_000_000_000n;
  assert.equal(parseBRL(formatBRL(maximum)), maximum);
  assert.throws(() => opts('expense', food, bank, maximum + 1n, 'overflow'));
  for (const total of [1n, 121n, 10000n, maximum]) {
    const count = total < 120n ? 1 : 120;
    const parts = splitInstallments(total, count);
    assert.equal(parts.reduce((a, b) => a + b, 0n), total);
    assert.ok(parts.every(p => p > 0n));
    assert.ok(parts[0] - parts.at(-1)! <= 1n);
  }
});
