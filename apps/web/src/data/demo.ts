import { aggregateBalance, createEvent, type Account, type JournalEvent } from '@financeiro/domain';

export const REFERENCE_DATE = '2026-10-14';
export type MovementKind = 'opening' | 'income' | 'expense' | 'transfer';
export interface AccountView { id: string; name: string; detail: string; balanceMinor: string }
export interface MovementView {
  id: string; kind: MovementKind; description: string; date: string;
  account: string; destination?: string; amountMinor: string;
}
export interface Snapshot {
  accounts: AccountView[]; movements: MovementView[]; balanceMinor: string;
  incomeMinor: string; expenseMinor: string;
}

const bank: Account = { id: 'bank', name: 'Conta do dia a dia', kind: 'asset' };
const reserve: Account = { id: 'reserve', name: 'Minha reserva', kind: 'asset' };
const equity: Account = { id: 'equity', name: 'Abertura', kind: 'equity' };
const income: Account = { id: 'income', name: 'Receitas', kind: 'income' };
const expense: Account = { id: 'expense', name: 'Despesas', kind: 'expense' };

// Synthetic immutable fixtures. Derivations reuse S0 rules; no mutable balance store.
const ledger: JournalEvent[] = [
  createEvent({ kind: 'opening', debitAccount: bank, creditAccount: equity, amountMinor: 100000n,
    occurredOn: '2026-10-13', description: 'Saldo de abertura', idempotencyKey: 'demo:opening' }),
  createEvent({ kind: 'expense', debitAccount: expense, creditAccount: bank, amountMinor: 3500n,
    occurredOn: REFERENCE_DATE, description: 'Almoço no bairro', idempotencyKey: 'demo:lunch' }),
  createEvent({ kind: 'transfer', debitAccount: reserve, creditAccount: bank, amountMinor: 10000n,
    occurredOn: REFERENCE_DATE, description: 'Um pouco para a reserva', idempotencyKey: 'demo:transfer' }),
];

export function getDemoSnapshot(): Snapshot {
  const events = ledger.filter(e => e.occurredOn <= REFERENCE_DATE);
  return {
    accounts: [bank, reserve].map((a, i) => ({ id: a.id, name: a.name,
      detail: i === 0 ? 'Conta corrente · amostra' : 'Poupança · amostra',
      balanceMinor: aggregateBalance(a, events).toString() })),
    balanceMinor: (aggregateBalance(bank, events) + aggregateBalance(reserve, events)).toString(),
    incomeMinor: aggregateBalance(income, events).toString(),
    expenseMinor: aggregateBalance(expense, events).toString(),
    movements: [
      { id: 'transfer', kind: 'transfer', description: 'Um pouco para a reserva', date: REFERENCE_DATE,
        account: bank.name, destination: reserve.name, amountMinor: '10000' },
      { id: 'lunch', kind: 'expense', description: 'Almoço no bairro', date: REFERENCE_DATE,
        account: bank.name, amountMinor: '3500' },
      { id: 'opening', kind: 'opening', description: 'Saldo de abertura', date: '2026-10-13',
        account: bank.name, amountMinor: '100000' },
    ],
  };
}
