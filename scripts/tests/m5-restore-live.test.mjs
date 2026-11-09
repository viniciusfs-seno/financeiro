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
 }finally{await db.query('rollback');if(f)await db.query('select private.m5_revoke_participant($1)',[f.user]);await db.end();}
});
