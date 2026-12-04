import {firstPasswordValid} from '../_shared/first-password.ts';
import bcrypt from 'npm:bcryptjs@3.0.3';

const origin = 'https://financeiro.decifaz.com.br';
const tokenPattern = /^[a-f0-9]{56}$/;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

Deno.serve({hostname:Deno.env.get('FINANCEIRO_EDGE_BIND')??'0.0.0.0'}, async request => {
  const headers = {'Cache-Control':'no-store', 'Content-Type':'application/json',
    'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'content-type, apikey'};
  const reply = (status: number) => new Response(status === 204 ? null : JSON.stringify({ok:status === 200}), {status, headers});
  if (request.headers.get('origin') !== origin) return reply(403);
  if (request.method === 'OPTIONS') return reply(204);
  if (request.method !== 'POST' || !request.body || !request.headers.get('content-type')?.startsWith('application/json')) return reply(400);
  try {
    const reader = request.body.getReader();
    const decoder = new TextDecoder('utf-8', {fatal:true});
    let size = 0, json = '';
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1024) { await reader.cancel(); return reply(400); }
      json += decoder.decode(value, {stream:true});
    }
    const body = JSON.parse(json + decoder.decode());
    if (!body || !firstPasswordValid(body.password) || typeof body.token !== 'string' || !tokenPattern.test(body.token)) return reply(400);
    const base = Deno.env.get('SUPABASE_URL');
    const anon = Deno.env.get('SUPABASE_ANON_KEY');
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!base || !anon || !service) return reply(503);
    const call = (path: string, key: string, method: string, data: unknown) => fetch(base + path, {
      method, headers:{apikey:key, Authorization:'Bearer '+key, 'Content-Type':'application/json'},
      body:JSON.stringify(data), signal:AbortSignal.timeout(8000),
    });
    const verified = await call('/auth/v1/verify', anon, 'POST', {type:'magiclink', token_hash:body.token});
    if (!verified.ok) return reply(400);
    const result = await verified.json();
    const id = result.user?.id;
    if (typeof id !== 'string' || !uuid.test(id)) return reply(400);
    const state = () => call('/rest/v1/rpc/manage_pilot_password_link', service, 'POST', {p_user:id});
    const allowed = await state();
    if (!allowed.ok) return reply(400);
    const oldHash = await allowed.json();
    if (typeof oldHash !== 'string') return reply(400);
    const changed = await call('/auth/v1/admin/users/'+id, service, 'PUT', {password:body.password});
    if (!changed.ok) return reply(400);
    const fetched = await state();
    if (!fetched.ok) return reply(409);
    const hash = await fetched.json();
    if (typeof hash !== 'string' || hash === oldHash || !/^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$/.test(hash) ||
        !await bcrypt.compare(body.password, hash)) return reply(409);
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(hash)));
    const fingerprint = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
    const finish = await call('/rest/v1/rpc/manage_pilot_password_link', service, 'POST', {p_user:id, p_fingerprint:fingerprint});
    return reply(finish.ok && await finish.json() === 'completed' ? 200 : 409);
  } catch { return reply(400); }
});
