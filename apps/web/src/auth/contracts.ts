import { parseCivilDate } from '@financeiro/domain';

export type Context = { state: 'not_started' | 'legacy_review_required' | 'integrity_error' } |
  { state: 'ready'; space_id: string; first_asset_account_id: string; opening_entry_id: string | null };
export interface AccountSnapshot {
  space_id: string; space_name: string; timezone: string; as_of: string;
  total_balance_minor: string;
  accounts: { id: string; name: string; currency: 'BRL'; balance_minor: string; archived_at: string | null }[];
  opening: { id: string; effective_on: string; amount_minor: string } | null;
}
export interface OnboardingRequest {
  p_request_id: string; p_space_name: string; p_timezone: string;
  p_account_name: string; p_opening_amount_minor: string; p_opening_on: string;
}
export class OnboardingInputError extends Error {
  constructor() { super('O banco recusou os campos. Revise nome, fuso, valor e data de abertura antes de tentar novamente.'); }
}
const invalid = () => new Error('Resposta incompatível. Nenhum valor será apresentado.');
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown): string { if (typeof value !== 'string' || !value) throw invalid(); return value; }
function uuid(value: unknown): string { const result = text(value); if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result)) throw invalid(); return result; }
function nullableUUID(value: unknown): string | null { return value === null ? null : uuid(value); }
function date(value: unknown): string { const result = text(value); parseCivilDate(result); return result; }
function money(value: unknown): string { const result = text(value); if (!/^(0|-?[1-9][0-9]*)$/.test(result)) throw invalid(); return result; }
export function readContext(value: unknown): Context {
  const v = object(value);
  if (v.version !== 1) throw invalid();
  if (v.state === 'ready') return { state: 'ready', space_id: uuid(v.space_id), first_asset_account_id: uuid(v.first_asset_account_id), opening_entry_id: nullableUUID(v.opening_entry_id) };
  if (v.state === 'not_started' || v.state === 'legacy_review_required' || v.state === 'integrity_error') return { state: v.state };
  throw invalid();
}
export function readSnapshot(value: unknown): AccountSnapshot {
  const v = object(value);
  if (v.version !== 1 || !Array.isArray(v.accounts)) throw invalid();
  const timezone = text(v.timezone);
  new Intl.DateTimeFormat('pt-BR', { timeZone: timezone });
  const accounts = v.accounts.map(value => {
    const a = object(value);
    if (a.currency !== 'BRL' || (a.archived_at !== null && typeof a.archived_at !== 'string')) throw invalid();
    return { id: uuid(a.id), name: text(a.name), currency: 'BRL' as const, balance_minor: money(a.balance_minor), archived_at: a.archived_at as string | null };
  });
  if (new Set(accounts.map(a => a.id)).size !== accounts.length) throw invalid();
  const total = money(v.total_balance_minor);
  if (accounts.reduce((sum, a) => sum + BigInt(a.balance_minor), 0n) !== BigInt(total)) throw invalid();
  let opening: AccountSnapshot['opening'] = null;
  if (v.opening !== null) { const o = object(v.opening); opening = { id: uuid(o.id), effective_on: date(o.effective_on), amount_minor: money(o.amount_minor) }; if (BigInt(opening.amount_minor) <= 0n) throw invalid(); }
  return { space_id: uuid(v.space_id), space_name: text(v.space_name), timezone, as_of: date(v.as_of), accounts, total_balance_minor: total, opening };
}
export function readCompletion(value: unknown, request: OnboardingRequest) {
  const v = object(value);
  if (v.version !== 1 || v.request_id !== request.p_request_id || typeof v.replayed !== 'boolean') throw invalid();
  uuid(v.space_id); uuid(v.first_asset_account_id); nullableUUID(v.opening_entry_id);
}
export function todayInZone(timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
