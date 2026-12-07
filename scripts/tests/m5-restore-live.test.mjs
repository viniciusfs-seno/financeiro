import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {connect} from '../local-db.mjs';
import {capture,recoveryOverlay,rehearse} from '../m5-backup-local.mjs';
import {fixture,bank} from '../../supabase/tests/helpers/recurrence.mjs';
test('M5 actual isolated restore replays old receipt and reapplies post-backup revocation before access',async()=>{
 const db=await connect();let f;try{
  f=await fixture(db);const email=`m5-restore-${randomUUID()}@example.invalid`,sid=randomUUID(),token=randomBytes(32).toString('hex');
  await db.query('update auth.users set email=$2,email_confirmed_at=now() where id=$1',[f.user,email]);await db.query('insert into auth.sessions(id,user_id,created_at) values($1,$2,now())',[sid,f.user]);
  await db.query('select private.m5_issue_invitation($1,$2)',[email,token]);
  await db.query('begin');try{
   await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[f.user,JSON.stringify({sub:f.user,session_id:sid})]);
   await db.query('select public.accept_local_beta_invitation($1)',[token]);await db.query('commit');
  }catch(e){await db.query('rollback');throw e;}
  // An active Muse key in the backup must not come back usable after the restore.
  const key=(await db.query(`insert into private.integration_clients(user_id,space_id,request_id,label,default_account_id)
   values($1,$2,gen_random_uuid(),'Muse fictício',$3) returning id`,[f.user,f.space,f.account])).rows[0].id;
  await db.query('insert into private.integration_secrets values($1,$2)',[key,randomBytes(32)]);
  await bank(db,f);const backup=await capture();
  await db.query('select private.m5_revoke_participant($1)',[f.user]);
  const overlay=await recoveryOverlay(backup.backup,backup.key);
  const result=await rehearse(backup.backup,backup.key,overlay.overlay);
  assert.equal(result.isolated_restore,'passed');assert.equal(result.revived_sessions,0);
  assert.equal(result.security_catalog,'identical');assert.equal(result.balances,'identical');
  assert.equal(result.anonymous_access,'denied');
  assert.equal(result.database_security,'identical');
  assert(result.persistent_auth_tables>0);
  assert.equal(result.journal_balanced,true);
  assert.equal(result.revocations.idempotent,true);assert(result.revocations.newly_revoked>=1);assert.equal(result.revocations.gate_denied,true);
  assert.match(result.replay,/same receipt/);
  assert(result.integration_keys_revoked>=1);
 }finally{await db.query('rollback');if(f)await db.query('select private.m5_revoke_participant($1)',[f.user]);await db.end();}
});

async function syntheticIdentity(db){
 const f=await fixture(db),email=`m5-restore-${randomUUID()}@example.invalid`,sid=randomUUID();
 await db.query('update auth.users set email=$2,email_confirmed_at=now() where id=$1',[f.user,email]);
 await db.query('insert into auth.sessions(id,user_id,created_at) values($1,$2,now())',[sid,f.user]);
 return {...f,email,sid};
}
async function accept(db,f,token){
 await db.query('begin');try{
  await db.query('set local role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[f.user,JSON.stringify({sub:f.user,session_id:f.sid})]);
  await db.query('select public.accept_local_beta_invitation($1)',[token]);await db.query('commit');
 }catch(e){await db.query('rollback');throw e;}
}
test('M5 remote review: restored pending invitations remain denied after explicit revocation or reissue',async()=>{
 const db=await connect(),issued=[];const control=(await db.query('select enabled from private.m5_pilot_control')).rows[0].enabled;try{
  const a=await syntheticIdentity(db),b=await syntheticIdentity(db),tokens=[randomBytes(32).toString('hex'),randomBytes(32).toString('hex')];
  for(const [index,f] of [a,b].entries())issued.push((await db.query('select private.m5_issue_invitation($1,$2) id',[f.email,tokens[index]])).rows[0].id);
  await db.query('update private.m5_pilot_control set enabled=true');const backup=await capture();
  await db.query('update private.m5_pilot_control set enabled=$1',[control]);
  await db.query("update private.m5_invitations set state='revoked' where id=$1",[issued[0]]);
  issued.push((await db.query('select private.m5_issue_invitation($1,$2) id',[b.email,randomBytes(32).toString('hex')])).rows[0].id);
  const overlay=await recoveryOverlay(backup.backup,backup.key);
  const result=await rehearse(backup.backup,backup.key,overlay.overlay,[{kind:'invitation',user_id:a.user,token:tokens[0]},{kind:'invitation',user_id:b.user,token:tokens[1]}]);
  assert.equal(result.denial_probes,2);assert.equal(result.revocations.idempotent,true);
 }finally{await db.query('rollback');await db.query('update private.m5_pilot_control set enabled=$1',[control]);await db.query("update private.m5_invitations set state='revoked' where id=any($1::uuid[])",[issued]);await db.end();}
});
test('M5 remote review: restore refuses a revoked participant whose identity predates backup but admission does not',async()=>{
 const db=await connect();let f;try{
  f=await syntheticIdentity(db);const backup=await capture(),token=randomBytes(32).toString('hex');
  await db.query('select private.m5_issue_invitation($1,$2)',[f.email,token]);await accept(db,f,token);
  await db.query('select private.m5_revoke_participant($1)',[f.user]);
  const overlay=await recoveryOverlay(backup.backup,backup.key);
  await assert.rejects(rehearse(backup.backup,backup.key,overlay.overlay,[{kind:'participant',user_id:f.user}]),/M5_RESTORE_REVOCATION_TARGET_MISSING/);
 }finally{await db.query('rollback');if(f)await db.query('select private.m5_revoke_participant($1)',[f.user]);await db.end();}
});

test('direct admissions without an invitation survive isolated restore and reapply revocation',async()=>{
 const db=await connect(), targets=[];
 const {rows:[saved]}=await db.query('select hosted,enabled,suspended,revision from private.m5_pilot_control');
 try{
  const a=await syntheticIdentity(db), b=await syntheticIdentity(db);
  targets.push(a.user,b.user);
  await db.query('update private.m5_pilot_control set hosted=true,enabled=true,suspended=true');
  await db.query(`insert into private.m5_initial_passwords(user_id,link_required,rotated_at,expires_at)
    select unnest($1::uuid[]),true,now(),now()+interval '1 day'`,[targets]);
  await db.query('select private.m5_open_direct_pilot($1,$2,$3)',[randomUUID(),saved.revision,targets]);
  const backup=await capture();
  await db.query('select private.m5_revoke_participant($1)',[a.user]);
  const overlay=await recoveryOverlay(backup.backup,backup.key);
  const result=await rehearse(backup.backup,backup.key,overlay.overlay,[{kind:'participant',user_id:a.user}]);
  assert.equal(result.isolated_restore,'passed');
  assert.equal(result.revived_sessions,0);
  assert.equal(result.revocations.idempotent,true);
  assert.equal(result.revocations.gate_denied,true);
  assert.equal(result.denial_probes,1);
 }finally{
  for(const actor of targets)await db.query('select private.m5_revoke_participant($1)',[actor]);
  await db.query('update private.m5_pilot_control set hosted=$1,enabled=$2,suspended=$3,revision=$4',
   [saved.hosted,saved.enabled,saved.suspended,saved.revision]);
  await db.end();
 }
});

test('OP-01/02: restore reapplies export revocation to a previously downloadable package', async () => {
 const db = await connect();
 const request = randomUUID();
 let f;
 async function asOwner(run) {
  await db.query('begin');
  try {
   await db.query('set local role authenticated');
   const amr = [{method:'password', timestamp:Math.floor(Date.now()/1000)}];
   await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
    [f.user, JSON.stringify({sub:f.user, session_id:f.sid, amr})]);
   await run();
   await db.query('commit');
  } catch (error) {
   await db.query('rollback');
   throw error;
  }
 }
 try {
  f = await syntheticIdentity(db);
  await asOwner(async () => {
   await db.query("select public.request_personal_privacy_package($1,'export',$2)", [request,f.space]);
   const {rows} = await db.query("select public.get_personal_privacy_package($1)->'package'->>'actor_id' actor", [request]);
   assert.equal(rows[0].actor, f.user);
  });
  const backup = await capture();
  await asOwner(() => db.query('select public.revoke_personal_privacy_package($1)', [request]));
  const overlay = await recoveryOverlay(backup.backup, backup.key);
  const probe = {kind:'export', user_id:f.user, request_id:request};
  await assert.rejects(rehearse(backup.backup, backup.key, null, [probe]), /M5_RESTORE_EXPORT_REVOCATION_NOT_PROVEN/);
  const result = await rehearse(backup.backup, backup.key, overlay.overlay, [probe]);
  assert.equal(result.denial_probes, 1);
  assert.equal(result.revocations.idempotent, true);
  assert.equal(result.revived_sessions, 0);
 } finally {
  await db.end();
 }
});
