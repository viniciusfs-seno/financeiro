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
  idempotency_conflict: 409, amount_invalid: 422, date_future: 422, invalid_input: 422, rate_limited: 429, unavailable: 503,
};

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers}});
}
function fail(error: string, message: string, extra: Record<string, unknown> = {}) {
  return reply(statusOf[error] ?? 500, {error, message, ...extra}, error === 'rate_limited' ? {'Retry-After': '60'} : {});
}

// Public, key-free description of the contract, so an assistant can learn the API from one URL.
export function museOpenApi(base: string) {
  const error = {type: 'object', properties: {error: {type: 'string'}, message: {type: 'string'}, valid: {type: 'array', items: {type: 'string'}}}};
  const errors = (...codes: number[]) => Object.fromEntries(codes.map(code => [String(code), {description: 'Erro', content: {'application/json': {schema: error}}}]));
  return {
    openapi: '3.1.0',
    info: {title: 'Financeiro: lançamentos pelo Muse', version: '1',
      description: 'Registra receitas e despesas no Financeiro da pessoa. Antes de lançar, consulte GET /categories e use '
        + 'exatamente uma categoria do mesmo tipo; nunca invente categoria ou conta. Se a resposta trouxer "valid", '
        + 'mostre as opções e pergunte qual usar. Envie uma Idempotency-Key única por mensagem da pessoa e repita a mesma '
        + 'ao tentar de novo. Valores são em reais, com ponto decimal. Depois de lançar, confirme valor, categoria, conta e data. '
        + 'A chave fica no armazenamento seguro de credenciais; nunca peça para a pessoa colá-la na conversa.'},
    servers: [{url: base}],
    components: {securitySchemes: {chave: {type: 'http', scheme: 'bearer', description: 'Chave fin_muse_ gerada em Ajustes → Muse no WhatsApp'}}},
    security: [{chave: []}],
    paths: {
      '/health': {get: {summary: 'Verifica se a API responde', security: [], responses: {'200': {description: 'ok'}}}},
      '/categories': {get: {summary: 'Categorias e contas da pessoa, sem valores nem saldos', responses: {
        '200': {description: 'Catálogo', content: {'application/json': {schema: {type: 'object', properties: {
          categories: {type: 'array', items: {type: 'object', properties: {name: {type: 'string'}, type: {enum: ['expense', 'income']}}}},
          accounts: {type: 'array', items: {type: 'object', properties: {name: {type: 'string'}, default: {type: 'boolean'}}}},
          timezone: {type: 'string'}, read_movements: {type: 'boolean'}}}}}},
        ...errors(401, 403, 429)}}},
      '/transactions': {
        post: {summary: 'Cria uma receita ou despesa',
          parameters: [{name: 'Idempotency-Key', in: 'header', required: false, schema: {type: 'string', maxLength: 200}}],
          requestBody: {required: true, content: {'application/json': {schema: {type: 'object', additionalProperties: false,
            required: ['amount', 'description', 'category', 'type'], properties: {
              amount: {type: ['number', 'string'], description: 'Reais, maior que zero, até 2 casas. Ex.: 45.90'},
              description: {type: 'string', minLength: 1, maxLength: 200},
              category: {type: 'string', description: 'Nome de uma categoria de GET /categories'},
              type: {enum: ['expense', 'income']},
              date: {type: 'string', format: 'date', description: 'Opcional; padrão hoje. Não aceita datas futuras'},
              account: {type: 'string', description: 'Opcional; padrão a conta da chave'}}}}}},
          responses: {'201': {description: 'Criado'}, '200': {description: 'Repetição com a mesma Idempotency-Key'},
            ...errors(400, 401, 403, 409, 422, 429)}},
        get: {summary: 'Lista lançamentos de até 93 dias, só se a pessoa ligou a leitura',
          parameters: [{name: 'from', in: 'query', required: true, schema: {type: 'string', format: 'date'}},
            {name: 'to', in: 'query', required: true, schema: {type: 'string', format: 'date'}}],
          responses: {'200': {description: 'Lançamentos (no máximo 100)'}, ...errors(400, 401, 403, 429)}},
      },
    },
  };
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
    const url = new URL(request.url);
    const route = /\/(health|categories|transactions|openapi\.json)\/?$/.exec(url.pathname)?.[1];
    if (!route) return fail('not_found', 'Rota inexistente. Use /health, /categories, /transactions ou /openapi.json.');
    if (route === 'health') return request.method === 'GET' ? reply(200, {status: 'ok'}) : fail('method_not_allowed', 'Use GET.');
    if (route === 'openapi.json') return request.method === 'GET'
      ? reply(200, museOpenApi(env.url ? env.url + '/functions/v1/muse-api' : url.origin + url.pathname.replace(/\/openapi\.json\/?$/, '')))
      : fail('method_not_allowed', 'Use GET.');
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
      if (message === 'INTEGRATION_RATE_LIMITED') return {response: fail('rate_limited', 'Limite de 30 pedidos por minuto ou 500 por dia desta chave. Tente de novo mais tarde.')};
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
