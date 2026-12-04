import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {createLocalTestUser,readLocalAuth} from '../../scripts/local-auth.mjs';

test('provisional password blocks direct financial access until real rotation and a fresh session',async()=>{
  const auth=await readLocalAuth(), fixture=await createLocalTestUser(auth), db=await connect();
  const api=(path,{method='POST',body={},session}={})=>fetch(auth.url+path,{
    method,headers:{apikey:auth.publicKey,...(session&&{Authorization:'Bearer '+session.access_token}),'Content-Type':'application/json'},
    body:JSON.stringify(body),
  });
  const signIn=password=>api('/auth/v1/token?grant_type=password',{body:{email:fixture.email,password}});
  const signInResponse=await signIn(fixture.password);
  assert.equal(signInResponse.status,200);
  const previous=await signInResponse.json(), actor=previous.user.id;
  const rpc=(session,name,body)=>api('/rest/v1/rpc/'+name,{session,body});
  async function denied(response,message) {
    assert.equal(response.status,403);
    assert.equal((await response.json()).message,message);
  }
  try {
    const {rows:[policy]}=await db.query(`select permissive,qual,with_check from pg_policies
      where schemaname='private' and tablename='m5_initial_passwords' and policyname='m5_initial_passwords_no_client_access'`);
    assert.deepEqual(policy,{permissive:'RESTRICTIVE',qual:'false',with_check:'false'});
    for(const role of ['anon','authenticated','service_role']) {
      const {rows:[acl]}=await db.query(`select
        has_table_privilege($1,'private.m5_initial_passwords','SELECT,INSERT,UPDATE,DELETE') as reads,
        has_function_privilege($1,'private.m5_arm_initial_password(uuid)','EXECUTE') as arms,
        has_function_privilege($1,'public.complete_pilot_initial_password()','EXECUTE') as finishes`,[role]);
      assert.deepEqual(acl,{reads:false,arms:false,finishes:role==='authenticated'});
    }
    await db.query('update private.m5_pilot_control set hosted=true,enabled=true,suspended=true');
    await db.query('select private.m5_arm_initial_password($1)',[actor]);
    await denied(await rpc(previous,'confirm_beta_financial_access'),'PILOT_PASSWORD_CHANGE_REQUIRED');
    await denied(await rpc(previous,'accept_local_beta_invitation',{p_token:'a'.repeat(64)}),'PILOT_PASSWORD_CHANGE_REQUIRED');
    await denied(await rpc(previous,'request_personal_privacy_package',{p_request_id:randomUUID(),p_kind:'export',p_space_id:null}),'PILOT_PASSWORD_CHANGE_REQUIRED');
    await denied(await rpc(previous,'complete_pilot_initial_password'),'PILOT_PASSWORD_CHANGE_REQUIRED');
    await db.query("update private.m5_initial_passwords set expires_at=now()-interval '1 second' where user_id=$1",[actor]);
    await denied(await rpc(previous,'confirm_beta_financial_access'),'PILOT_PASSWORD_EXPIRED');
    await denied(await rpc(previous,'complete_pilot_initial_password'),'PILOT_PASSWORD_EXPIRED');
    await db.query('select private.m5_arm_initial_password($1)',[actor]);
    const same=await api('/auth/v1/user',{method:'PUT',session:previous,body:{password:fixture.password}});
    assert.equal(same.ok,false,'Auth must reject the same provisional password');
    const password='New-1!'+randomBytes(20).toString('hex');
    const update=await api('/auth/v1/user',{method:'PUT',session:previous,body:{password}});
    assert.equal(update.status,200);
    await denied(await rpc(previous,'get_personal_account_snapshot'),'PILOT_PASSWORD_CHANGE_REQUIRED');
    const complete=await rpc(previous,'complete_pilot_initial_password');
    assert.equal(complete.status,200);
    assert.equal(await complete.json(),true);
    const replay=await rpc(previous,'complete_pilot_initial_password');
    assert.equal(replay.status,200);
    assert.equal(await replay.json(),true);
    await denied(await rpc(previous,'get_personal_account_snapshot'),'PILOT_PASSWORD_SIGN_IN_AGAIN');
    assert.equal((await signIn(fixture.password)).ok,false);
    const fresh=await signIn(password);
    assert.equal(fresh.status,200);
    const next=await fresh.json();
    await denied(await rpc(next,'confirm_beta_financial_access'),'PILOT_SUSPENDED');
    await db.query('update private.m5_pilot_control set suspended=false');
    await denied(await rpc(next,'get_personal_account_snapshot'),'PILOT_ACCESS_REQUIRED');
    const {rows:[saved]}=await db.query('select fingerprint is null as cleared from private.m5_initial_passwords where user_id=$1',[actor]);
    assert.equal(saved.cleared,true);
  } finally {
    await db.query('update private.m5_pilot_control set hosted=false,enabled=false,suspended=false');
    await db.end();
  }
});

test('email setup can only finish through the privileged hash comparison',async()=>{
 const auth=await readLocalAuth(), user=await createLocalTestUser(auth), db=await connect();
 const call=(name,key,body={})=>fetch(auth.url+'/rest/v1/rpc/'+name,{
  method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify(body),
 });
 try {
  await db.query('update private.m5_pilot_control set hosted=true,enabled=true,suspended=true');
  await db.query('select private.m5_arm_password_link($1)',[user.id]);
  const login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{
   method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password}),
  });
  assert.equal(login.status,200);
  const {access_token:token}=await login.json();
  const bypass=await call('complete_pilot_initial_password',token);
  assert.equal(bypass.status,403);
  assert.equal((await bypass.json()).message,'PILOT_SETUP_LINK_REQUIRED');
  assert.equal((await call('manage_pilot_password_link',token,{p_user:user.id})).ok,false);
  const read=await call('manage_pilot_password_link',auth.adminKey,{p_user:user.id});
  assert.equal(read.status,200);
  assert.equal(typeof await read.json(),'string');
  const {rows:[original]}=await db.query("select encode(sha256(convert_to(encrypted_password,'UTF8')),'hex') digest from auth.users where id=$1",[user.id]);
  const stale=await call('manage_pilot_password_link',auth.adminKey,{p_user:user.id,p_fingerprint:original.digest});
  assert.equal(await stale.json(),null);
  // Hosted Auth can clear the provisional password when it verifies the email.
  // Preserve the original fingerprint and reproduce that state without changing Auth.
  for(const cleared of [null,'']){
   await db.query('update auth.users set encrypted_password=$1 where id=$2',[cleared,user.id]);
   const pending=await call('manage_pilot_password_link',auth.adminKey,{p_user:user.id});
   assert.equal(await pending.json(),'');
   const missing=await call('manage_pilot_password_link',auth.adminKey,{
    p_user:user.id,p_fingerprint:'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
   });
   assert.equal(await missing.json(),null,'a missing password cannot complete setup');
  }
  const changed=await fetch(auth.url+'/auth/v1/admin/users/'+user.id,{
   method:'PUT',headers:{apikey:auth.publicKey,Authorization:'Bearer '+auth.adminKey,'Content-Type':'application/json'},
   body:JSON.stringify({password:'Changed!safe507s4'}),
  });
  assert.equal(changed.status,200);
  const invalid=await call('manage_pilot_password_link',auth.adminKey,{p_user:user.id,p_fingerprint:'0'.repeat(64)});
  assert.equal(await invalid.json(),null);
  const {rows:[replacement]}=await db.query("select encode(sha256(convert_to(encrypted_password,'UTF8')),'hex') digest from auth.users where id=$1",[user.id]);
  const complete=await call('manage_pilot_password_link',auth.adminKey,{p_user:user.id,p_fingerprint:replacement.digest});
  assert.equal(await complete.json(),'completed');
  const replay=await call('manage_pilot_password_link',auth.adminKey,{p_user:user.id,p_fingerprint:replacement.digest});
  assert.equal(await replay.json(),null);
  const fresh=await fetch(auth.url+'/auth/v1/token?grant_type=password',{
   method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},
   body:JSON.stringify({email:user.email,password:'Changed!safe507s4'}),
  });
  assert.equal(fresh.status,200,'the account can sign in with the chosen password');
 } finally {
  await db.query('update private.m5_pilot_control set hosted=false,enabled=false,suspended=false');
  await db.end();
 }
});
