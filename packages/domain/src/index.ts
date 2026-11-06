/** Money is represented exclusively in signed integer minor units (centavos). */
export type Money = bigint;
export type ISODate = `${number}-${number}-${number}`;
export type AccountKind = 'asset' | 'liability' | 'expense' | 'income' | 'equity';
export type EventKind = 'opening' | 'income' | 'expense' | 'transfer' | 'card_purchase' | 'card_payment';

export interface Account { id: string; kind: AccountKind; name: string; }
export interface JournalLine { accountId: string; debitMinor: Money; }
export interface JournalEvent {
  kind: EventKind;
  idempotencyKey: string;
  occurredOn: ISODate;
  description: string;
  lines: readonly [JournalLine, JournalLine];
}

const MAX_MINOR = 900_000_000_000_000n;

export function parseBRL(value: string): Money {
  const clean = value.trim().replace(/\s/g, '').replace(/^([+-]?)R\$/, '$1');
  if (!/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(clean)) {
    throw new Error('Valor monetário inválido. Use 1.234,56 ou 1234,56.');
  }
  const negative = clean.startsWith('-');
  const normalized = clean.replace(/^[+-]/, '');
  const [whole, decimals = ''] = normalized.split(',');
  const minor = BigInt(whole.replace(/\./g, '')) * 100n + BigInt(decimals.padEnd(2, '0') || '0');
  if (minor > MAX_MINOR) throw new Error('Valor excede o limite suportado.');
  return negative ? -minor : minor;
}

export function formatBRL(value: Money): string {
  if (value > MAX_MINOR || value < -MAX_MINOR) throw new Error('Valor excede o limite suportado.');
  const abs = value < 0n ? -value : value;
  const digits = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${value < 0n ? '-' : ''}R$ ${digits},${(abs % 100n).toString().padStart(2, '0')}`;
}

export function splitInstallments(totalMinor: Money, count: number): readonly Money[] {
  if (totalMinor <= 0n || totalMinor > MAX_MINOR) throw new Error('Total inválido.');
  if (!Number.isSafeInteger(count) || count < 1 || count > 120 || BigInt(count) > totalMinor) throw new Error('Número de parcelas inválido para o valor.');
  const n = BigInt(count);
  const base = totalMinor / n;
  const extra = totalMinor % n;
  return Array.from({ length: count }, (_, index) => base + (BigInt(index) < extra ? 1n : 0n));
}

/** Civil dates are not instants: all functions operate in UTC just for calendar arithmetic. */
export function parseCivilDate(input: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) throw new Error('Data deve estar em AAAA-MM-DD.');
  const [year, month, day] = input.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 9999 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error('Data civil inválida.');
  }
  return date;
}
export function toCivilDate(date: Date): ISODate {
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1900 || date.getUTCFullYear() > 9999) {
    throw new Error('Data civil inválida.');
  }
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}` as ISODate;
}
export function addMonthsClamped(date: ISODate, months: number): ISODate {
  if (!Number.isSafeInteger(months) || Math.abs(months) > 1200) throw new Error('Número de meses inválido.');
  const source = parseCivilDate(date);
  const monthStart = new Date(Date.UTC(source.getUTCFullYear(), source.getUTCMonth() + months, 1));
  const endOfMonth = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate();
  monthStart.setUTCDate(Math.min(source.getUTCDate(), endOfMonth));
  return toCivilDate(monthStart);
}
export function dateInMonth(year: number, month: number, preferredDay: number): ISODate {
  if (!Number.isInteger(preferredDay) || preferredDay < 1 || preferredDay > 31) throw new Error('Dia preferido inválido.');
  const first = parseCivilDate(`${year}-${String(month).padStart(2, '0')}-01`);
  const end = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(preferredDay, end)).padStart(2, '0')}` as ISODate;
}

const expected: Record<EventKind, readonly [AccountKind, AccountKind]> = {
  opening: ['asset', 'equity'],
  income: ['asset', 'income'],
  expense: ['expense', 'asset'],
  transfer: ['asset', 'asset'],
  card_purchase: ['expense', 'liability'],
  card_payment: ['liability', 'asset'],
};

export function createEvent(input: {
  kind: EventKind;
  debitAccount: Account;
  creditAccount: Account;
  amountMinor: Money;
  occurredOn: ISODate;
  description: string;
  idempotencyKey: string;
}): JournalEvent {
  if (input.amountMinor <= 0n || input.amountMinor > MAX_MINOR) throw new Error('Valor deve ser positivo e dentro do limite.');
  if (input.debitAccount.id === input.creditAccount.id) throw new Error('Lançamento não pode movimentar a mesma conta nas duas pontas.');
  const description = input.description.replace(/^ +| +$/g, '');
  if ([...description].length > 300) throw new Error('Descrição longa demais.');
  // PostgreSQL btrim(text) removes ASCII spaces, not all Unicode whitespace.
  const key = input.idempotencyKey.replace(/^ +| +$/g, '');
  if (!key || [...key].length > 120) throw new Error('Chave idempotente inválida.');
  parseCivilDate(input.occurredOn);
  const pair = expected[input.kind];
  if (input.debitAccount.kind !== pair[0] || input.creditAccount.kind !== pair[1]) {
    throw new Error(`Tipos de conta inválidos para ${input.kind}.`);
  }
  return {
    kind: input.kind,
    idempotencyKey: key,
    occurredOn: input.occurredOn,
    description,
    lines: [
      { accountId: input.debitAccount.id, debitMinor: input.amountMinor },
      { accountId: input.creditAccount.id, debitMinor: -input.amountMinor },
    ],
  };
}

export function assertBalanced(event: JournalEvent): void {
  if (event.lines.length < 2 || event.lines.reduce((a, l) => a + l.debitMinor, 0n) !== 0n) {
    throw new Error('Lançamento contábil não balanceado.');
  }
  if (event.lines.some(line => line.debitMinor === 0n)) throw new Error('Linha de valor zero.');
}

export function aggregateBalance(account: Account, events: readonly JournalEvent[]): Money {
  for (const event of events) assertBalanced(event);
  const signed = events.flatMap(e => e.lines).filter(l => l.accountId === account.id)
    .reduce((a, l) => a + l.debitMinor, 0n);
  return ['liability', 'income', 'equity'].includes(account.kind) ? -signed : signed;
}

/** Simulates database uniqueness for local unit tests; SQL enforces real idempotency. */
export function addEventOnce(events: readonly JournalEvent[], candidate: JournalEvent): readonly JournalEvent[] {
  assertBalanced(candidate);
  const existing = events.find(event => event.idempotencyKey === candidate.idempotencyKey);
  if (!existing) return [...events, candidate];
  if (JSON.stringify({ ...existing, lines: existing.lines.map(l => ({ ...l, debitMinor: l.debitMinor.toString() })) }) !==
    JSON.stringify({ ...candidate, lines: candidate.lines.map(l => ({ ...l, debitMinor: l.debitMinor.toString() })) })) {
    throw new Error('Chave de idempotência reutilizada com conteúdo diferente.');
  }
  return events;
}

/** Fixed calendar version. Version selection and persistence belong to the server. */
export interface CardCycleRules {
  closingDay: number;
  dueDay: number;
}

export interface CardCycle {
  startsOn: ISODate;
  closesOn: ISODate;
  dueOn: ISODate;
}

export interface CardInstallment extends CardCycle {
  index: number;
  count: number;
  amountMinor: Money;
}

function validateCardCycleRules(rules: CardCycleRules): void {
  for (const day of [rules.closingDay, rules.dueDay]) {
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      throw new Error('Dia de fechamento/vencimento deve estar entre 1 e 31.');
    }
  }
}

/** Month anchors always use day 1: February must not change the preferred day. */
function preferredDate(monthAnchor: ISODate, day: number): ISODate {
  const date = parseCivilDate(monthAnchor);
  return dateInMonth(date.getUTCFullYear(), date.getUTCMonth() + 1, day);
}

function cycleClosingInMonth(monthAnchor: ISODate, rules: CardCycleRules): CardCycle {
  const closesOn = preferredDate(monthAnchor, rules.closingDay);
  const startsOn = preferredDate(addMonthsClamped(monthAnchor, -1), rules.closingDay);
  const sameMonthDue = preferredDate(monthAnchor, rules.dueDay);
  const dueOn = sameMonthDue > closesOn
    ? sameMonthDue
    : preferredDate(addMonthsClamped(monthAnchor, 1), rules.dueDay);
  return { startsOn, closesOn, dueOn };
}

/** Civil window [previous close, close); purchases on closing day use the next cycle. */
export function cardCycleForDate(occurredOn: ISODate, rules: CardCycleRules): CardCycle {
  parseCivilDate(occurredOn);
  validateCardCycleRules(rules);
  let monthAnchor = `${occurredOn.slice(0, 7)}-01` as ISODate;
  if (occurredOn >= preferredDate(monthAnchor, rules.closingDay)) {
    monthAnchor = addMonthsClamped(monthAnchor, 1);
  }
  return cycleClosingInMonth(monthAnchor, rules);
}

/** Preview only: scheduling installments never creates ledger events or bank movements. */
export function planCardInstallments(input: {
  occurredOn: ISODate;
  totalMinor: Money;
  count: number;
  rules: CardCycleRules;
}): readonly CardInstallment[] {
  const amounts = splitInstallments(input.totalMinor, input.count);
  const first = cardCycleForDate(input.occurredOn, input.rules);
  const firstMonth = `${first.closesOn.slice(0, 7)}-01` as ISODate;
  return amounts.map((amountMinor, index) => ({
    ...cycleClosingInMonth(addMonthsClamped(firstMonth, index), input.rules),
    index: index + 1,
    count: input.count,
    amountMinor,
  }));
}

// Additive pure S4A-T1 surface; financial contracts above remain unchanged.
export * from './recurrences.ts';
export * from './recurrence-attendance.ts';
export * from './central.ts';
export * from './payables.ts';
export * from './planning.ts';
