// HTTP contract for the Muse (WhatsApp) assistant. Runtime-neutral: the Edge Function serves it
// with Deno, and the local tests call it from Node against the local PostgREST.
// The assistant only ever holds a revocable key; the database decides everything else.

export interface MuseEnv { url: string; serviceKey: string }
type Fetch = typeof fetch;

const keyPattern = /^fin_muse_[0-9a-f]{64}$/;
const amountPattern = /^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/;
const datePattern = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const fields = new Set(['amount', 'description', 'category', 'date', 'type', 'account']);
const maxBody = 4096;

// Error codes from the database or this module, mapped to the documented HTTP statuses.
const statusOf: Record<string, number> = {
  missing_field: 400, field_unknown: 400, type_invalid: 400, description_invalid: 400, category_invalid: 400,
  account_invalid: 400, date_invalid: 400, range_invalid: 400, idempotency_key_invalid: 400, body_invalid: 400,
  unauthorized: 401, access_denied: 403, reading_disabled: 403, not_found: 404, method_not_allowed: 405,
  idempotency_conflict: 409, amount_invalid: 422, date_future: 422, invalid_input: 422, unavailable: 503,
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}});
}
function fail(error: string, message: string, extra: Record<string, unknown> = {}) {
  return reply(statusOf[error] ?? 500, {error, message, ...extra});
}
const internal = () => fail('internal_error', 'Erro interno. Nada foi registrado ou o resultado é incerto; repita com a mesma Idempotency-Key.');

async function sha256(value: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

// Reais as a decimal string to integer cents, without floating point arithmetic.
export function amountMinor(value: unknown): string | null {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : typeof value === 'string' ? value.trim() : '';
  const match = amountPattern.exec(text);
  if (!match) return null;
  const minor = (BigInt(match[1]) * 100n + BigInt((match[2] ?? '.').slice(1).padEnd(2, '0'))).toString();
  return minor === '0' ? null : minor;
}
export const amountReais = (minor: string) => Number(minor) / 100;

function validDate(text: string) {
  if (!datePattern.test(text)) return false;
  const date = new Date(text + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json') || !request.body) return null;
  const reader = request.body.getReader(), decoder = new TextDecoder('utf-8', {fatal: true});
  let size = 0, text = '';
  for (;;) {
    const {value, done} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBody) { await reader.cancel(); return null; }
    text += decoder.decode(value, {stream: true});
  }
  const body = JSON.parse(text + decoder.decode());
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
}

export async function handleMuse(request: Request, env: MuseEnv, fetchImpl: Fetch = fetch): Promise<Response> {
  try {
    const route = /\/(health|categories|transactions)\/?$/.exec(new URL(request.url).pathname)?.[1];
    if (!route) return fail('not_found', 'Rota inexistente. Use /health, /categories ou /transactions.');
    if (route === 'health') return request.method === 'GET' ? reply(200, {status: 'ok'}) : fail('method_not_allowed', 'Use GET.');
    if (!(route === 'transactions' ? ['GET', 'POST'] : ['GET']).includes(request.method)) return fail('method_not_allowed', 'Método não permitido.');

    const key = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
    if (!key || !keyPattern.test(key)) return fail('unauthorized', 'Chave de API ausente ou inválida.');
    const p_token_hash = await sha256(key);
    if (!env.url || !env.serviceKey) return fail('unavailable', 'Integração indisponível.');

    async function rpc(name: string, params: Record<string, unknown>) {
      const response = await fetchImpl(env.url + '/rest/v1/rpc/' + name, {
        method: 'POST', signal: AbortSignal.timeout(10000),
        headers: {apikey: env.serviceKey, Authorization: 'Bearer ' + env.serviceKey, 'Content-Type': 'application/json'},
        body: JSON.stringify({p_token_hash, ...params}),
      });
      const data = await response.json().catch(() => null) as Record<string, unknown> | null;
      if (response.ok) return {data};
      const message = String(data?.message ?? '');
      if (message === 'INTEGRATION_UNAUTHORIZED') return {response: fail('unauthorized', 'Chave de API ausente ou inválida.')};
      if (message === 'INTEGRATION_ACCESS_DENIED' || message.startsWith('PILOT_')) return {response: fail('access_denied', 'Acesso ao Financeiro suspenso ou indisponível para esta conta.')};
      return {response: internal()};
    }
    // Validation results from the database carry {error, message, valid?}.
    const refused = (data: Record<string, unknown> | null) => typeof data?.error === 'string'
      ? fail(data.error, String(data.message ?? 'Pedido recusado.'), Array.isArray(data.valid) ? {valid: data.valid} : {}) : null;

    if (route === 'categories') {
      const {data, response} = await rpc('integration_catalog', {});
      return response ?? reply(200, data);
    }

    if (request.method === 'GET') {
      const query = new URL(request.url).searchParams, from = query.get('from') ?? '', to = query.get('to') ?? '';
      if (!validDate(from) || !validDate(to)) return fail('range_invalid', 'Informe from e to no formato YYYY-MM-DD.');
      const {data, response} = await rpc('integration_list_movements', {p_from: from, p_to: to});
      if (response) return response;
      const denied = refused(data);
      if (denied) return denied;
      const items = (data?.items as Record<string, string>[]).map(({amount_minor, ...item}) => ({...item, amount: amountReais(amount_minor)}));
      return reply(200, {items, truncated: data?.truncated === true});
    }

    let body: Record<string, unknown> | null;
    try { body = await readJson(request); } catch { body = null; }
    if (!body) return fail('body_invalid', 'Envie um objeto JSON de até 4 KB com Content-Type: application/json.');
    const unknown = Object.keys(body).filter(name => !fields.has(name));
    if (unknown.length) return fail('field_unknown', 'Campos não aceitos: ' + unknown.join(', ') + '.', {valid: [...fields]});
    const missing = ['amount', 'description', 'category', 'type'].filter(name => body[name] === undefined || body[name] === null || body[name] === '');
    if (missing.length) return fail('missing_field', 'Campos obrigatórios ausentes: ' + missing.join(', ') + '.');
    if (typeof body.type !== 'string' || !['expense', 'income'].includes(body.type)) return fail('type_invalid', 'Use "expense" para despesa ou "income" para receita.');
    const minor = amountMinor(body.amount);
    if (!minor) return fail('amount_invalid', 'Informe um valor maior que zero, em reais, com até 2 casas decimais.');
    if (typeof body.description !== 'string' || typeof body.category !== 'string' || (body.account !== undefined && typeof body.account !== 'string'))
      return fail('body_invalid', 'description, category e account devem ser texto.');
    if (body.date !== undefined && (typeof body.date !== 'string' || !validDate(body.date))) return fail('date_invalid', 'Use a data no formato YYYY-MM-DD.');
    const {data, response} = await rpc('integration_post_movement', {
      p_idempotency_key: request.headers.get('idempotency-key'), p_type: body.type, p_amount_minor: minor,
      p_effective_on: body.date ?? null, p_description: body.description, p_category: body.category, p_account: body.account ?? null,
    });
    if (response) return response;
    const denied = refused(data);
    if (denied) return denied;
    if (data?.status !== 'created' && data?.status !== 'replayed') return internal();
    const {status, amount_minor, ...saved} = data as Record<string, string>;
    return reply(status === 'created' ? 201 : 200, {...saved, amount: amountReais(amount_minor)});
  } catch {
    return internal();
  }
}
