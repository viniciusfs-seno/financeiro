import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {connect} from '../../scripts/local-db.mjs';
import {fixture} from './helpers/recurrence.mjs';
async function actor(db){const f=await fixture(db);f.session=randomUUID();f.email=`m5-${randomUUID()}@example.invalid`;
 await db.query('update auth.users set email=$2,email_confirmed_at=now() where id=$1',[f.user,f.email]);await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[f.session,f.user]);return f;}
async function auth(db,f){await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[f.user,JSON.stringify({sub:f.user,session_id:f.session})]);}
async function as(db,f,fn){await db.query('begin');try{await auth(db,f);const r=await fn();await db.query('commit');return r;}catch(e){await db.query('rollback');throw e;}}
async function issue(db,f){const token=randomBytes(32).toString('hex');const id=(await db.query('select private.m5_issue_invitation($1,$2) id',[f.email,token])).rows[0].id;return{id,token};}
const accept=(db,f,token)=>as(db,f,async()=>(await db.query('select public.accept_local_beta_invitation($1) r',[token])).rows[0].r);
test('M5 accepted invitation metadata follows immutable identity after email reassignment',()=>scenario(async(db,a)=>{
 const invite=await issue(db,a);await accept(db,a,invite.token);const b=await actor(db);
 await db.query('begin');try{
  await db.query('update auth.users set email=$2 where id=$1',[a.user,`m5-renamed-${randomUUID()}@example.invalid`]);
  await db.query('update auth.users set email=$2 where id=$1',[b.user,a.email]);
  const own=(await db.query('select private.m5_security_metadata($1) r',[a.user])).rows[0].r;
  const other=(await db.query('select private.m5_security_metadata($1) r',[b.user])).rows[0].r;
  assert.equal(other.invitations.some(i=>i.id===invite.id),false,'recycled email cannot expose accepted invitation of another identity');
  assert.equal(own.invitations.some(i=>i.id===invite.id),true,'accepted invitation remains in original identity history');
 }finally{await db.query('rollback');}
}));
test('M5 admission through pre-request gate serializes two sessions without shared-to-exclusive deadlock',()=>scenario(async(db,a)=>{
 const invite=await issue(db,a),left=await connect(),right=await connect();
 const run=async c=>{try{return await as(c,a,async()=>{
  await c.query("select set_config('request.path','/rpc/accept_local_beta_invitation',true)");
  await c.query('select public.m5_request_gate()');
  return (await c.query('select public.accept_local_beta_invitation($1) r',[invite.token])).rows[0].r;
 });}catch(e){return {error:e.code};}};
 try{
  await db.query('begin');await db.query("select pg_advisory_xact_lock(hashtextextended('m5:pilot:capacity',0))");
  const pids=(await Promise.all([left,right].map(async c=>(await c.query('select pg_backend_pid() pid')).rows[0].pid)));
  const pending=Promise.all([run(left),run(right)]);let blocked=false;const deadline=Date.now()+4000;
  while(Date.now()<deadline){blocked=(await db.query("select count(*)::int n from pg_stat_activity where pid=any($1) and wait_event_type='Lock'",[pids])).rows[0].n===2;if(blocked)break;await nextTurn();}
  assert.equal(blocked,true);await db.query('commit');const results=await pending;
  assert(results.every(r=>r.accepted===true),JSON.stringify(results));
  assert.deepEqual(results.map(r=>r.replayed).sort(),[false,true]);
 }finally{await db.query('rollback');await left.end();await right.end();}
}));
test('M5 catalog: exact wrappers have safe search_path, 8s and no anonymous execute',async()=>{
 const db=await connect();try{
 const names=['request_personal_privacy_package','get_personal_privacy_package','revoke_personal_privacy_package','accept_local_beta_invitation','m5_request_gate'];
 const rows=(await db.query("select p.proname,p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') client from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any($1)",[names])).rows;
 assert.equal(rows.length,5);assert(rows.every(r=>r.prosecdef&&!r.anon&&r.client&&r.proconfig.includes('search_path=""')&&r.proconfig.includes('statement_timeout=8s')));
 assert.equal((await db.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname like 'm5_%' and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))")).rows[0].n,0);
 }finally{await db.end();}
});
async function scenario(fn){const db=await connect();try{await fn(db,await actor(db));}finally{
 await db.query('rollback');await db.query("update private.m5_invitations set state='revoked' where email like 'm5-%@example.invalid'");
 await db.query("update private.m5_participants set state='revoked',revoked_at=clock_timestamp(),revision=revision+1 where state='active' and user_id in (select id from auth.users where email like 'm5-%@example.invalid')");await db.end();}}
test('M5 invitation possession plus confirmed exact identity, not email alone, authorizes once',()=>scenario(async(db,a)=>{
 const b=await actor(db),i=await issue(db,a);await assert.rejects(accept(db,b,i.token),{code:'42501'});
 assert.equal((await accept(db,a,i.token)).replayed,false);assert.equal((await accept(db,a,i.token)).replayed,true);
 const stored=(await db.query('select * from private.m5_invitations where id=$1',[i.id])).rows[0];assert.notEqual(stored.token_hash,i.token);assert.equal(stored.accepted_by,a.user);
 assert.equal((await db.query('select count(*)::int n from private.m5_participants where user_id=$1',[a.user])).rows[0].n,1);
}));
test('M5 expired/revoked invitation and unverified identity fail closed',()=>scenario(async(db,a)=>{
 for(const change of ["expires_at=now()-interval '1 second'","state='revoked'"]){const i=await issue(db,a);await db.query('update private.m5_invitations set '+change+' where id=$1',[i.id]);await assert.rejects(accept(db,a,i.token),{code:'42501'});}
 const i=await issue(db,a);await db.query('update auth.users set email_confirmed_at=null where id=$1',[a.user]);await assert.rejects(accept(db,a,i.token),{code:'42501'});
}));
test('M5 private administration cannot be called as authenticated or anonymous',()=>scenario(async(db,a)=>{
 await assert.rejects(as(db,a,()=>db.query('select private.m5_issue_invitation($1,$2)',[a.email,randomBytes(32).toString('hex')])),{code:'42501'});
 await assert.rejects(as(db,a,()=>db.query('select private.m5_revoke_participant($1)',[a.user])),{code:'42501'});
 await assert.rejects(as(db,a,()=>db.query('update private.m5_pilot_control set enabled=true')),{code:'42501'});
}));
test('M5 revoked participant keeps no protected API access even with the original unexpired session',()=>scenario(async(db,a)=>{
 const i=await issue(db,a);await accept(db,a,i.token);await as(db,a,()=>db.query('select public.m5_request_gate()'));
 await db.query('select private.m5_revoke_participant($1)',[a.user]);
 assert.equal((await db.query('select count(*)::int n from auth.sessions where id=$1',[a.session])).rows[0].n,1);
 await assert.rejects(as(db,a,()=>db.query('select public.m5_request_gate()')),{code:'42501'});
 await assert.rejects(accept(db,a,i.token),{code:'42501'});
}));
for(const revokeFirst of [false,true])test(`M5 access/revocation transaction boundary: ${revokeFirst?'revocation':'access'} acquires first`,()=>scenario(async(db,a)=>{
 const i=await issue(db,a);await accept(db,a,i.token);const other=await connect(),observer=await connect();
 try{
  await db.query('begin');
  if(revokeFirst)await db.query('select private.m5_revoke_participant($1)',[a.user]);
  else{await auth(db,a);await db.query('select public.m5_request_gate()');}
  const pid=(await other.query('select pg_backend_pid() pid')).rows[0].pid;
  const pending=(revokeFirst?as(other,a,()=>other.query('select public.m5_request_gate()')):other.query('select private.m5_revoke_participant($1)',[a.user])).then(()=>({ok:true}),e=>({code:e.code}));
  let locked=false;const deadline=Date.now()+4000;
  while(Date.now()<deadline){locked=(await observer.query("select wait_event_type='Lock' b from pg_stat_activity where pid=$1",[pid])).rows[0]?.b===true;if(locked)break;await nextTurn();}
  assert.equal(locked,true);await db.query('commit');assert.deepEqual(await pending,revokeFirst?{code:'42501'}:{ok:true});
  await assert.rejects(as(other,a,()=>other.query('select public.m5_request_gate()')),{code:'42501'});
 }finally{await db.query('rollback');await other.end();await observer.end();}
}));
test('M5 enabled pilot and suspension deny unknown users without weakening legacy default',()=>scenario(async(db,a)=>{
 await as(db,a,()=>db.query('select public.m5_request_gate()'));
 await db.query('begin');try{await db.query('update private.m5_pilot_control set enabled=true');await auth(db,a);
  await assert.rejects(db.query('select public.m5_request_gate()'),{code:'42501'});
 }finally{await db.query('rollback');}
}));
test('M5 capacity reserves five invitation slots and rejects a sixth',()=>scenario(async(db)=>{
 let last;for(let i=0;i<5;i++){last=await actor(db);await issue(db,last);}
 await issue(db,last); // Reissue consumes the same reserved slot, not a sixth.
 const extra=await actor(db);await assert.rejects(issue(db,extra),{code:'54000'});
}));
test('M5 real simultaneous acceptance serializes: one participant and one replay',()=>scenario(async(db,a)=>{
 const i=await issue(db,a),other=await connect(),observer=await connect();
 try{
  await db.query('begin');await auth(db,a);const first=(await db.query('select public.accept_local_beta_invitation($1) r',[i.token])).rows[0].r;
  const pid=(await other.query('select pg_backend_pid() pid')).rows[0].pid,pending=accept(other,a,i.token);
  let locked=false;const deadline=Date.now()+4000;
  while(Date.now()<deadline){locked=(await observer.query("select wait_event_type='Lock' b from pg_stat_activity where pid=$1",[pid])).rows[0]?.b===true;if(locked)break;await nextTurn();}
  assert.equal(locked,true);await db.query('commit');const replay=await pending;assert.equal(first.replayed,false);assert.equal(replay.replayed,true);
 }finally{await db.query('rollback');await other.end();await observer.end();}
}));
for(const commit of [true,false])test(`M5 last invitation slot: waiting operator revalidates after holder ${commit?'COMMIT':'ROLLBACK'}`,()=>scenario(async(db)=>{
 for(let i=0;i<4;i++)await issue(db,await actor(db));
 const a=await actor(db),b=await actor(db),other=await connect(),observer=await connect();
 try{
  await db.query('begin');await issue(db,a);
  const pid=(await other.query('select pg_backend_pid() pid')).rows[0].pid;
  const pending=issue(other,b).then(value=>({value}),error=>({error}));
  let locked=false;const deadline=Date.now()+4000;
  while(Date.now()<deadline){locked=(await observer.query("select wait_event_type='Lock' b from pg_stat_activity where pid=$1",[pid])).rows[0]?.b===true;if(locked)break;await nextTurn();}
  assert.equal(locked,true);await db.query(commit?'commit':'rollback');const outcome=await pending;
  if(commit)assert.equal(outcome.error?.code,'54000');else assert(outcome.value?.id);
  assert.equal((await db.query("select count(*)::int n from private.m5_invitations where state='pending' and expires_at>now()")).rows[0].n,5);
 }finally{await db.query('rollback');await other.end();await observer.end();}
}));
