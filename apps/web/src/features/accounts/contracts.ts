import { parseBRL, parseCivilDate } from '@financeiro/domain';

export interface AccountRequest {
  p_request_id: string;
  p_name: string;
  p_opening_amount_minor: string;
  p_opening_on: string;
}
export interface AccountReceipt {
  account_id: string;
  entry_id: string | null;
}
export class AccountInputError extends Error {
  constructor() { super('O banco recusou os campos. Revise nome, saldo inicial e data antes de tentar novamente.'); }
}
export class AccountConflictError extends Error {
  constructor() { super('Este pedido já foi usado com outros dados. Confira suas contas antes de iniciar outro cadastro. Não reenviaremos este pedido.'); }
}
export class AccountFieldError extends Error {
  constructor(public field: 'name' | 'amount' | 'date', message: string) { super(message); }
}
export function prepareAccount(name: string, amount: string, date: string, asOf: string): Omit<AccountRequest, 'p_request_id'> {
  const clean = name.replace(/^ +| +$/g, '');
  if ([...clean].length < 1 || [...clean].length > 100) throw new AccountFieldError('name', 'Use um nome de 1 a 100 caracteres.');
  let minor: bigint;
  try { minor = parseBRL(amount); } catch { throw new AccountFieldError('amount', 'Informe um saldo válido em reais e centavos, dentro do limite suportado.'); }
  if (minor < 0n) throw new AccountFieldError('amount', 'O saldo inicial deve ser zero ou positivo.');
  try { parseCivilDate(date); } catch { throw new AccountFieldError('date', 'Escolha uma data válida entre 1900 e 9999.'); }
  parseCivilDate(asOf);
  if (date > asOf) throw new AccountFieldError('date', 'Escolha uma data até a data de referência consultada no banco.');
  return { p_name: clean, p_opening_amount_minor: minor.toString(), p_opening_on: date };
}
const invalid = () => new Error('Não foi possível verificar o recibo da conta.');
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
}
function uuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function readAccountResult(value: unknown, request: AccountRequest, space: string): AccountReceipt {
  const v = object(value);
  if (v.version !== 1 || v.operation !== 'account_create' || v.request_id !== request.p_request_id || v.space_id !== space
    || typeof v.replayed !== 'boolean' || !uuid(v.account_id) || v.category_id !== null || v.classification_id !== null || v.revision !== null
    || (request.p_opening_amount_minor === '0' ? v.entry_id !== null : !uuid(v.entry_id))) throw invalid();
  return { account_id: v.account_id, entry_id: v.entry_id as string | null };
}
export function readAccountLookup(value: unknown, request: AccountRequest, space: string): AccountReceipt | null {
  const v = object(value);
  if (v.version !== 1) throw invalid();
  if (v.state === 'not_found') return null;
  if (v.state !== 'found') throw invalid();
  return readAccountResult(v.result, request, space);
}
