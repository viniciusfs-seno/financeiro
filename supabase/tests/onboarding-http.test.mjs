import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { readLocalAuth, createLocalTestUser } from '../../scripts/local-auth.mjs';

test('S1-B Data API: Auth A/B/anon, signup fechado e snapshot monetário textual', async () => {
  const auth = await readLocalAuth();
  async function request(path, token, body) {
    const response = await fetch(auth.url + path, { method: body === undefined ? 'GET' : 'POST',
      headers: { apikey: auth.publicKey, Authorization: `Bearer ${token ?? auth.publicKey}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    return { status: response.status, data: await response.json() };
  }
  const users = [];
  for (let i = 0; i < 2; i++) {
    const user = await createLocalTestUser(auth);
    const login = await request('/auth/v1/token?grant_type=password', null, { email: user.email, password: user.password });
    assert.equal(login.status, 200, 'Login local fictício');
    const token = login.data.access_token;
    const context = await request('/rest/v1/rpc/get_personal_onboarding_context', token, {});
    assert.equal(context.data.state, 'not_started');
    const payload = { p_request_id: randomUUID(), p_space_name: `HTTP fictício ${i}`, p_timezone: 'UTC', p_account_name: 'Conta HTTP fictícia', p_opening_amount_minor: i === 0 ? '900000000000000' : '0', p_opening_on: '2020-01-01' };
    const result = await request('/rest/v1/rpc/complete_personal_onboarding', token, payload);
    assert.equal(result.status, 200);
    const retry = await request('/rest/v1/rpc/complete_personal_onboarding', token, payload);
    assert.equal(retry.data.space_id, result.data.space_id); assert.equal(retry.data.replayed, true);
    users.push({ token, ...result.data });
  }
  const a = users[0];
  // Aggregate above JS safe integer, created exclusively through authorized S0 RPC.
  const technical = await request('/rest/v1/technical_accounts?purpose=eq.opening_equity', a.token);
  const equity = technical.data[0].account_id;
  for (let i = 0; i < 11; i++) {
    const posted = await request('/rest/v1/rpc/post_financial_event', a.token, { p_space_id: a.space_id, p_kind: 'opening', p_debit_account_id: a.first_asset_account_id, p_credit_account_id: equity, p_amount_minor: i === 10 ? '1' : '900000000000000', p_effective_on: '2020-01-01', p_description: 'Agregado fictício exato', p_idempotency_key: `s1b-http-${i}` });
    assert.equal(posted.status, 200);
  }
  const snapshot = await request('/rest/v1/rpc/get_personal_account_snapshot', a.token, {});
  assert.equal(snapshot.status, 200);
  assert.equal(snapshot.data.total_balance_minor, '9900000000000001');
  assert.equal(snapshot.data.accounts[0].balance_minor, '9900000000000001');
  assert.equal(snapshot.data.opening.amount_minor, '900000000000000');
  for (const table of ['personal_space_bootstraps', 'technical_accounts']) {
    const own = await request(`/rest/v1/${table}?select=space_id`, users[1].token);
    assert.ok(own.data.length > 0 && own.data.every(r => r.space_id === users[1].space_id));
    const foreign = await request(`/rest/v1/${table}?space_id=eq.${a.space_id}`, users[1].token);
    assert.deepEqual(foreign.data, []);
    assert.equal((await request(`/rest/v1/${table}`, null)).status, 401);
  }
  for (const rpc of ['get_personal_onboarding_context', 'get_personal_account_snapshot']) assert.equal((await request('/rest/v1/rpc/' + rpc, null, {})).status, 401);
  const closedSignup = await request('/auth/v1/signup', null, { email: `signup-${randomUUID()}@example.invalid`, password: randomBytes(24).toString('base64url') });
  assert.equal(closedSignup.status, 422);
  assert.equal(closedSignup.data.error_code, 'signup_disabled');
});
