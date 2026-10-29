import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { connect, run } from '../../scripts/local-db.mjs';

test('Data API local: sessões reais A/B, anon, RPC e saldos por corte', async () => {
  const db = await connect(); await db.end(); // Guard container/port before any request.
  const binary = fileURLToPath(new URL('../../node_modules/supabase/dist/supabase.js', import.meta.url));
  // Credentials stay in memory; never print status, request headers or auth bodies.
  const status = JSON.parse(run(process.execPath, [binary, 'status', '--output', 'json'], {
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED:'1', DO_NOT_TRACK:'1' },
  }));
  assert.equal(status.API_URL, 'http://127.0.0.1:15421');
  async function request(path, { token, method = 'GET', body, admin = false } = {}) {
    const response = await fetch(`${status.API_URL}${path}`, {
      method, headers: { apikey: status.ANON_KEY,
        Authorization: `Bearer ${admin ? status.SERVICE_ROLE_KEY : token ?? status.ANON_KEY}`,
        'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json();
    return { status: response.status, data };
  }
  const users = [];
  for (let i=0; i<2; i++) {
    const email = `s0-${randomUUID()}@example.invalid`;
    const password = randomBytes(24).toString('base64url');
    const created = await request('/auth/v1/admin/users', { admin:true, method:'POST',
      body:{email,password,email_confirm:true} });
    assert.equal(created.status,200,'Create synthetic local auth user');
    const signed = await request('/auth/v1/token?grant_type=password', { method:'POST', body:{email,password} });
    assert.equal(signed.status,200,'Sign in synthetic local user');
    const token = signed.data.access_token;
    const space = randomUUID();
    const createdSpace = await request('/rest/v1/financial_spaces', { token, method:'POST',
      body:{id:space,owner_user_id:created.data.id,name:`S0 HTTP ${i}`} });
    assert.equal(createdSpace.status,201);
    const bank = randomUUID(), equity = randomUUID();
    const accounts = await request('/rest/v1/accounts', { token, method:'POST',body:[
      {id:bank,space_id:space,kind:'asset',name:'Banco fictício'},
      {id:equity,space_id:space,kind:'equity',name:'Abertura'},
    ] });
    assert.equal(accounts.status,201);
    users.push({token,space,bank,equity});
  }
  const payload = u => ({p_space_id:u.space,p_kind:'opening',p_debit_account_id:u.bank,
    p_credit_account_id:u.equity,p_amount_minor:'100000',p_effective_on:'2026-10-14',
    p_description:'Abertura fictícia',p_idempotency_key:'http-opening'});
  for (const u of users) {
    const result = await request('/rest/v1/rpc/post_financial_event',{token:u.token,method:'POST',body:payload(u)});
    assert.equal(result.status,200);
    const repeated = await request('/rest/v1/rpc/post_financial_event',{token:u.token,method:'POST',body:payload(u)});
    assert.equal(repeated.status,200);
    assert.equal(repeated.data,result.data);
  }
  for (let i=0;i<2;i++) {
    const u=users[i], foreign=users[1-i];
    for (const table of ['financial_spaces','memberships','accounts','journal_entries','journal_lines','account_balances']) {
      const field = table==='financial_spaces' ? 'id' : 'space_id';
      const own = await request(`/rest/v1/${table}?select=${field}`,{token:u.token});
      assert.equal(own.status,200,table);
      assert.ok(own.data.length>0,table);
      assert.ok(own.data.every(row => row[field]===u.space),table);
      const anon = await request(`/rest/v1/${table}?select=${field}`);
      assert.equal(anon.status,401,table);
    }
    const attack = await request('/rest/v1/rpc/post_financial_event',
      {token:u.token,method:'POST',body:payload(foreign)});
    assert.equal(attack.status,403);
    const cutoff = await request('/rest/v1/rpc/account_balances_as_of',
      {token:u.token,method:'POST',body:{p_space_id:u.space,p_as_of:'2026-10-13'}});
    assert.equal(cutoff.status,200);
    assert.ok(cutoff.data.every(r => r.balance_minor===0));
    const today = await request('/rest/v1/rpc/account_balances_as_of',
      {token:u.token,method:'POST',body:{p_space_id:u.space,p_as_of:'2026-10-14'}});
    assert.equal(today.status,200);
    assert.ok(today.data.every(r => r.balance_minor===100000));
  }
  const anon = await request('/rest/v1/rpc/post_financial_event',{method:'POST',body:payload(users[0])});
  assert.equal(anon.status,401);
  // Retained only in the guarded disposable DB: deleting posted history is prohibited.
});
