import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { container, connect, run } from '../local-db.mjs';
import { readLocalAuth, createLocalTestUser } from '../local-auth.mjs';
import { capture, recoveryOverlay, rehearse } from '../m5-backup-local.mjs';

const financeLabRoot = fileURLToPath(new URL('../../', import.meta.url));

async function signIn(auth, user) {
 const response = await fetch(`${auth.url}/auth/v1/token?grant_type=password`, {
  method: 'POST', headers: {apikey:auth.publicKey, 'Content-Type':'application/json'},
  body: JSON.stringify({email:user.email, password:user.password}),
  signal: AbortSignal.timeout(15000),
 });
 assert.equal(response.status, 200, 'login sintético');
 return response.json();
}

test('piloto sintético: convite, suspensão, saída e recuperação com origem parada', async () => {
 const auth = await readLocalAuth();
 const db = await connect();
 let invitation, backup, overlay;
 const probe = {};
 const rpc = (session, method, body={}) => fetch(`${auth.url}/rest/v1/rpc/${method}`, {
  method:'POST', headers:{apikey:auth.publicKey, Authorization:`Bearer ${session.access_token}`, 'Content-Type':'application/json'},
  body:JSON.stringify(body),
  signal:AbortSignal.timeout(15000),
 });
 async function expectDenied(session, method, message, body) {
  const response = await rpc(session, method, body);
  assert.equal(response.status, 403, method);
  assert.equal((await response.json()).message === message, true, `causa da recusa de ${method}`);
 }
 async function suspend(enabled) {
  const {rows:[control]} = await db.query('select revision from private.m5_pilot_control');
  const {rows:[receipt]} = await db.query('select private.m5_set_suspension($1,$2,$3) result', [randomUUID(), control.revision, enabled]);
  assert.equal(receipt.result.suspended, enabled);
 }
 try {
  const {rows:[control]} = await db.query('select enabled,suspended from private.m5_pilot_control');
  assert.deepEqual(control, {enabled:false, suspended:false}, 'o harness deve começar com o piloto desabilitado');
  const user = await createLocalTestUser(auth);
  const visitor = await createLocalTestUser(auth);
  const session = await signIn(auth, user), outsider = await signIn(auth, visitor);
  const userId = session.user.id;
  probe.user_id = userId;
  const onboarding = await rpc(session, 'complete_personal_onboarding', {
   p_request_id:randomUUID(), p_space_name:'Homologação sintética', p_timezone:'UTC',
   p_account_name:'Conta fictícia', p_opening_amount_minor:'10000', p_opening_on:'2020-01-01',
  });
  assert.equal(onboarding.status, 200);
  const token = randomBytes(32).toString('hex');
  const issued = await db.query('select private.m5_issue_invitation($1,$2) id', [user.email,token]);
  invitation = issued.rows[0].id;
  await db.query('update private.m5_pilot_control set enabled=true');
  await expectDenied(outsider, 'get_personal_account_snapshot', 'PILOT_ACCESS_REQUIRED');
  await expectDenied(outsider, 'accept_local_beta_invitation', 'INVITATION_UNAVAILABLE', {p_token:token});
  assert.equal((await rpc(session,'accept_local_beta_invitation',{p_token:token})).status,200);
  assert.equal((await rpc(session,'get_personal_account_snapshot')).status,200);

  await suspend(true);
  await expectDenied(session, 'get_personal_account_snapshot', 'PILOT_SUSPENDED');
  const request = randomUUID();
  const rights = await rpc(session, 'request_personal_privacy_package', {p_request_id:request,p_kind:'export',p_space_id:null});
  assert.equal(rights.status,200,'canal de direitos durante suspensão');
  const downloaded = await rpc(session, 'get_personal_privacy_package', {p_request_id:request});
  assert.equal(downloaded.status, 200);
  assert.match(downloaded.headers.get('cache-control'), /no-store/);
  assert.equal((await downloaded.json()).package.actor_id === userId, true);
  await suspend(false);
  assert.equal((await rpc(session,'get_personal_account_snapshot')).status,200);
  backup = await capture();

  assert.equal((await rpc(session,'revoke_personal_privacy_package',{p_request_id:request})).status,200);
  await db.query('select private.m5_revoke_participant($1)', [userId]);
  await expectDenied(session, 'get_personal_account_snapshot', 'PILOT_ACCESS_REVOKED');
  const fresh = await signIn(auth, user);
  await expectDenied(fresh, 'get_personal_account_snapshot', 'PILOT_ACCESS_REVOKED');
  await expectDenied(fresh, 'get_personal_privacy_package', 'PRIVACY_PACKAGE_UNAVAILABLE', {p_request_id:request});
  overlay = await recoveryOverlay(backup.backup, backup.key);
  probe.request_id = request;
 } finally {
  try {
   if (invitation) {
    await db.query('update private.m5_pilot_control set enabled=false,suspended=false');
    await db.query("update private.m5_invitations set state='revoked' where id=$1",[invitation]);
    await db.query('select private.m5_revoke_participant($1)', [probe.user_id]);
   }
  } finally {
   await db.end();
  }
 }

 // The normal harness stop preserves the source volume. Recovery starts only
 // after both the protected source container and API are unavailable.
 run(process.execPath, ['scripts/local-db.mjs','stop'], {cwd:financeLabRoot});
 const runningSource = run('docker', ['ps','--filter',`name=^/${container}$`,'--format','{{.Names}}']);
 assert.equal(runningSource.trim(), '');
 await assert.rejects(fetch(`${auth.url}/auth/v1/health`, {signal:AbortSignal.timeout(5000)}));
 const result = await rehearse(backup.backup, backup.key, overlay.overlay, [
  {kind:'participant', user_id:probe.user_id},
  {kind:'export', ...probe},
 ]);
 assert.equal(result.denial_probes, 2);
 assert.equal(result.revived_sessions, 0);
 assert.equal(result.revocations.gate_denied, true);
 assert.equal(result.revocations.idempotent, true);
 assert.equal(result.network, 'none');
});
