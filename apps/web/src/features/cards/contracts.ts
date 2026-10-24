import { civil, envelope, id, invalid, money, nullableId, record, text } from '../ledger/contracts';
export interface Invoice { id: string; starts_on: string; closes_on: string; due_on: string; raw_minor: string; remaining_minor: string }
export interface CardTransaction {
  id: string; kind: 'purchase' | 'payment' | 'refund' | 'reverse'; entry_id: string; amount_minor: string;
  effective_on: string; description: string; account_id: string; installment_count: number;
  purchase_root_id: string | null; reversal_of: string | null; category_id: string | null; corrected: boolean;
  items: { invoice_id: string; index: number; amount_minor: string }[];
}
export interface Card {
  id: string; revision: string; liability_account_id: string;
  settings: { name: string; limit_minor: string | null; preferred_account_id: string | null; archived: boolean };
  cycles: { id: string; effective_from: string; closing_day: number; due_day: number }[];
  invoices: Invoice[]; applications: { source_invoice_id: string; target_invoice_id: string; amount_minor: string; applied_on: string }[];
  net_minor: string; due_minor: string; credit_minor: string; transactions: CardTransaction[]; next_cursor: string | null;
}
export interface CardsView {
  as_of: string; today: string; horizon: string; from: string; cards: Card[];
  cash_minor: string; cash_flow_minor: string; consumption_minor: string; card_consumption_minor: string;
  card_obligations_minor: string; card_credit_minor: string; projected_cash_minor: string;
}
const integer = (v: unknown, max: number) => { if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > max) throw invalid(); return v; };
const boolean = (v: unknown) => { if (typeof v !== 'boolean') throw invalid(); return v; };
const array = (v: unknown): unknown[] => { if (!Array.isArray(v)) throw invalid(); return v; };
function readTransaction(value: unknown): CardTransaction {
  const v = record(value); if (!['purchase','payment','refund','reverse'].includes(String(v.kind))) throw invalid();
  const items = array(v.items).map(value => { const i = record(value); return { invoice_id: id(i.invoice_id), index: integer(i.index, 120), amount_minor: money(i.amount_minor) }; });
  const amount = money(v.amount_minor); if (BigInt(amount) <= 0n || BigInt(amount) > 900000000000000n) throw invalid();
  return { id: id(v.id), kind: v.kind as CardTransaction['kind'], entry_id: id(v.entry_id), amount_minor: amount,
    effective_on: civil(v.effective_on), description: text(v.description), account_id: id(v.account_id), installment_count: integer(v.installment_count, 120),
    purchase_root_id: nullableId(v.purchase_root_id), reversal_of: nullableId(v.reversal_of), category_id: nullableId(v.category_id), corrected: boolean(v.corrected), items };
}
export function readCards(value: unknown, space: string): CardsView {
  const v = envelope(value, space);
  const cards = array(v.cards).map(value => {
    const c = record(value), settings = record(c.settings), agenda = record(c.agenda);
    const invoices = array(agenda.invoices).map(value => { const i = record(value); const remaining = money(i.remaining_minor);
      if (BigInt(remaining) < 0n) throw invalid();
      return { id: id(i.id), starts_on: civil(i.starts_on), closes_on: civil(i.closes_on), due_on: civil(i.due_on), raw_minor: money(i.raw_minor), remaining_minor: remaining }; });
    const net = money(agenda.net_liability_minor);
    const credit = money(c.credit_minor);
    if (new Set(invoices.map(i => i.id)).size !== invoices.length || invoices.some(i => !(i.starts_on < i.closes_on && i.closes_on < i.due_on))
      || invoices.reduce((sum, i) => sum + BigInt(i.raw_minor), 0n) !== BigInt(net)
      || invoices.reduce((sum, i) => sum + BigInt(i.remaining_minor), 0n) - BigInt(credit) !== BigInt(net)) throw invalid();
    const applications = array(agenda.applications).map(value => { const a = record(value);
      const result = { source_invoice_id: id(a.source_invoice_id), target_invoice_id: id(a.target_invoice_id), amount_minor: money(a.amount_minor), applied_on: civil(a.applied_on) };
      if (BigInt(result.amount_minor) <= 0n || !invoices.some(i => i.id === result.source_invoice_id) || !invoices.some(i => i.id === result.target_invoice_id)) throw invalid(); return result; });
    const revision = text(c.revision); if (!/^[1-9][0-9]*$/.test(revision)) throw invalid();
    return { id: id(c.id), revision, liability_account_id: id(c.liability_account_id),
      settings: { name: text(settings.name), limit_minor: settings.limit_minor === null ? null : money(settings.limit_minor), preferred_account_id: nullableId(settings.preferred_account_id), archived: boolean(settings.archived) },
      cycles: array(c.cycles).map(value => { const r = record(value); return { id: id(r.id), effective_from: civil(r.effective_from), closing_day: integer(r.closing_day,31), due_day: integer(r.due_day,31) }; }),
      invoices, applications, net_minor: net, due_minor: money(c.due_minor), credit_minor: credit,
      transactions: array(c.transactions).map(readTransaction), next_cursor: nullableId(c.next_cursor) };
  });
  if (new Set(cards.map(c => c.id)).size !== cards.length) throw invalid();
  const cash = money(v.cash_minor), due = money(v.card_obligations_minor), projected = money(v.projected_cash_minor);
  if (BigInt(cash) - BigInt(due) !== BigInt(projected)) throw invalid();
  return { as_of: civil(v.as_of), today: civil(v.today), from: civil(v.from), horizon: civil(v.horizon), cards,
    cash_minor: cash, cash_flow_minor:money(v.cash_flow_minor), card_obligations_minor: due, projected_cash_minor: projected,
    consumption_minor: money(v.consumption_minor), card_consumption_minor: money(v.card_consumption_minor), card_credit_minor: money(v.card_credit_minor) };
}
