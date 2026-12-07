import { parseCivilDate } from '@financeiro/domain';

export type Params = Record<string, unknown>;
export type Rpc = (method: string, params: Params, signal: AbortSignal) => Promise<unknown>;
export interface Category { id: string; kind: 'income' | 'expense'; name: string; archived_at: string | null; icon?: string | null }
export interface Line { id: string; account_id: string; account_name: string; account_kind: string; archived_at: string | null; amount_minor: string }
export interface Movement {
  id: string; space_id: string; kind: string; effective_on: string; description: string; origin: string;
  created_at: string; created_by: string; amount_minor: string; lines: Line[];
  classifiable: boolean; line_id: string | null; category_id: string | null; category_name: string | null;
  category_archived_at: string | null; revision: string | null;
  corrections: CorrectionLink[];
}
export interface CorrectionLink { id: string; original_entry_id: string; reversal_entry_id: string; replacement_entry_id: string | null; reason: string; created_by: string; created_at: string }
export interface Page<T> { items: T[]; next_cursor: Params | null; from?: string; to?: string; as_of?: string; timezone?: string }
export const invalid = () => new Error('Resposta incompatível. Nenhum dado será apresentado.');
export function record(value: unknown): Params { if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid(); return value as Params; }
export function text(value: unknown): string { if (typeof value !== 'string') throw invalid(); return value; }
export function id(value: unknown): string { const s = text(value); if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) throw invalid(); return s; }
export function nullableId(value: unknown) { return value === null ? null : id(value); }
export function nullableText(value: unknown) { return value === null ? null : text(value); }
export function money(value: unknown): string { const s = text(value); if (!/^(0|-?[1-9][0-9]*)$/.test(s)) throw invalid(); return s; }
export function civil(value: unknown): string { const s = text(value); parseCivilDate(s); return s; }
export function envelope(value: unknown, space: string) { const v = record(value); if (v.version !== 1 || id(v.space_id) !== space) throw invalid(); return v; }
function cursor(value: unknown) { return value === null ? null : record(value); }
export function category(value: unknown): Category {
  const v = record(value); if (v.kind !== 'income' && v.kind !== 'expense') throw invalid();
  return { id: id(v.id), kind: v.kind, name: text(v.name), archived_at: nullableText(v.archived_at), icon: typeof v.icon === 'string' ? v.icon : null };
}
export function movement(value: unknown, space: string): Movement {
  const v = record(value);
  if (id(v.space_id) !== space || !Array.isArray(v.lines) || typeof v.classifiable !== 'boolean') throw invalid();
  const lines = v.lines.map(value => { const l = record(value); return { id: id(l.id), account_id: id(l.account_id), account_name: text(l.account_name), account_kind: text(l.account_kind), archived_at: nullableText(l.archived_at), amount_minor: money(l.amount_minor) }; });
  const amount = money(v.amount_minor);
  if (lines.length < 2 || new Set(lines.map(l => l.id)).size !== lines.length || new Set(lines.map(l => l.account_id)).size !== lines.length
    || lines.some(l => l.amount_minor === '0') || lines.reduce((sum, l) => sum + BigInt(l.amount_minor), 0n) !== 0n
    || lines.reduce((sum, l) => sum + (BigInt(l.amount_minor) > 0n ? BigInt(l.amount_minor) : 0n), 0n) !== BigInt(amount)) throw invalid();
  const revision = nullableText(v.revision), line = nullableId(v.line_id), cat = nullableId(v.category_id);
  if (v.classifiable ? (!line || !lines.some(l => l.id === line) || !revision || !/^(0|[1-9][0-9]*)$/.test(revision)) : (line !== null || revision !== null || cat !== null)) throw invalid();
  return { id: id(v.id), space_id: space, kind: text(v.kind), effective_on: civil(v.effective_on), description: text(v.description), origin: text(v.origin),
    created_at: text(v.created_at), created_by: id(v.created_by), amount_minor: amount, lines,
    classifiable: v.classifiable, line_id: line, category_id: cat, category_name: nullableText(v.category_name), category_archived_at: nullableText(v.category_archived_at), revision,
    corrections: readCorrections(v.corrections) };
}
function readCorrections(value: unknown): CorrectionLink[] {
  if (!Array.isArray(value)) throw invalid();
  return value.map(value => { const v = record(value); return { id: id(v.id), original_entry_id: id(v.original_entry_id), reversal_entry_id: id(v.reversal_entry_id), replacement_entry_id: nullableId(v.replacement_entry_id), reason: text(v.reason), created_by: id(v.created_by), created_at: text(v.created_at) }; });
}
export function readMovements(value: unknown, space: string): Page<Movement> {
  const v = envelope(value, space); if (!Array.isArray(v.items)) throw invalid();
  const items = v.items.map(m => movement(m, space)); if (new Set(items.map(i => i.id)).size !== items.length) throw invalid();
  return { items, next_cursor: cursor(v.next_cursor), from: civil(v.from), to: civil(v.to), as_of: civil(v.as_of), timezone: text(v.timezone) };
}
export function readCategories(value: unknown, space: string): Page<Category> {
  const v = envelope(value, space); if (!Array.isArray(v.items)) throw invalid();
  for (const item of v.items) if (id(record(item).space_id) !== space) throw invalid();
  const items = v.items.map(category); if (new Set(items.map(i => i.id)).size !== items.length) throw invalid();
  return { items, next_cursor: cursor(v.next_cursor) };
}
export const labels: Record<string, string> = { opening: 'Saldo inicial', income: 'Receita', expense: 'Despesa', transfer: 'Transferência', card_purchase: 'Compra no cartão', card_payment: 'Pagamento de fatura', reversal: 'Lançamento desfeito', card_refund:'Estorno de cartão', card_reversal:'Compensação de cartão' };
export function categoryLabel(m: Movement) { return m.classifiable ? (m.category_name ?? 'Não classificado') : ['opening', 'transfer', 'reversal'].includes(m.kind) ? 'Sem categoria' : 'Sem categoria'; }
/** Account name for pickers; the id suffix only tells apart accounts with the same name. */
export const accountName = (a: { id: string; name: string }, all: { name: string }[]) => all.filter(x => x.name === a.name).length > 1 ? `${a.name} · ${a.id.slice(-8)}` : a.name;
/** Category name with its emoji, when the person chose one. */
export const categoryName = (c: { name: string; icon?: string | null }) => c.icon ? `${c.icon} ${c.name}` : c.name;
