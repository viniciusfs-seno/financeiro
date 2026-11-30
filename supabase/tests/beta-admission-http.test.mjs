import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';

test('M5 real HTTP gate: enabled pilot denies uninvited identity and original JWT after revocation',async()=>{
 const auth=await readLocalAuth(),a=await createLocalTestUser(auth),b=await createLocalTestUser(auth),db=await connect();
 async function signIn(user){const r=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});if(!r.ok)throw Error('Synthetic Auth failed; body omitted');return r.json();}
 const sa=await signIn(a),sb=await signIn(b);
 const rpc=(session,method,body={})=>fetch(auth.url+'/rest/v1/rpc/'+method,{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 try{
  const onboard=await rpc(sa,'complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Beta fictício M5',p_timezone:'UTC',p_account_name:'Conta fictícia',p_opening_amount_minor:'10000',p_opening_on:'2020-01-01'});assert.equal(onboard.status,200);
  const disabled=await rpc(sa,'confirm_beta_financial_access');
  assert.equal(disabled.status,403);assert.equal((await disabled.json()).message,'PILOT_PROFILE_UNAVAILABLE');
  assert.equal((await db.query("select has_function_privilege('anon','public.confirm_beta_financial_access()','EXECUTE') allowed")).rows[0].allowed,false);
  const token=randomBytes(32).toString('hex');await db.query('select private.m5_issue_invitation($1,$2)',[a.email,token]);
  await db.query('update private.m5_pilot_control set enabled=true');
  assert.equal((await rpc(sb,'get_personal_account_snapshot')).status,403);
  assert.equal((await rpc(sb,'confirm_beta_financial_access')).status,403);
  const accepted=await rpc(sa,'accept_local_beta_invitation',{p_token:token});assert.equal(accepted.status,200);
  assert.equal((await accepted.json()).accepted,true);assert.equal((await rpc(sa,'get_personal_account_snapshot')).status,200);
  const ready=await rpc(sa,'confirm_beta_financial_access');assert.equal(ready.status,200);assert.equal(await ready.json(),true);
  await db.query('select private.m5_revoke_participant($1)',[sa.user.id]);
  assert.equal((await rpc(sa,'get_personal_account_snapshot')).status,403);
  assert.equal((await rpc(sa,'confirm_beta_financial_access')).status,403);
  assert.equal((await rpc(sa,'request_personal_privacy_package',{p_request_id:randomUUID(),p_kind:'export',p_space_id:null})).status,403);
  assert.equal((await db.query('select count(*)::int n from auth.sessions where user_id=$1',[sa.user.id])).rows[0].n>0,true,'session remains: denial is admission enforcement, not token expiry');
  const rightsSession=await signIn(a);
  assert.equal((await rpc(rightsSession,'get_personal_account_snapshot')).status,403,'fresh login does not reactivate financial access');
  const rights=await rpc(rightsSession,'request_personal_privacy_package',{p_request_id:randomUUID(),p_kind:'export',p_space_id:null});
  assert.equal(rights.status,200,'separate newly authenticated rights channel remains available');
  const receipt=await rights.json();const own=await rpc(rightsSession,'get_personal_privacy_package',{p_request_id:receipt.request_id});
  assert.equal(own.status,200);assert.equal((await own.json()).package.actor_id,sa.user.id);
  assert.match(own.headers.get('cache-control'),/no-store/);
  assert.equal((await rpc(sb,'get_personal_privacy_package',{p_request_id:receipt.request_id})).status,403,'fresh B cannot download A rights package');
  assert.equal((await rpc(rightsSession,'request_personal_privacy_package',{p_request_id:randomUUID(),p_kind:'execute_erasure',p_space_id:null})).status,400,'no destructive kind');
  for(const method of ['get_personal_cards','get_personal_onboarding_context','get_personal_experience_preferences'])
   assert.equal((await rpc(rightsSession,method)).status,403,'rights session does not gain other operations');
  const parts=rightsSession.access_token.split('.');
  const forged=JSON.parse(Buffer.from(parts[1],'base64url'));forged.sub=sb.user.id;
  const altered={access_token:[parts[0],Buffer.from(JSON.stringify(forged)).toString('base64url'),parts[2]].join('.')};
  assert.equal((await rpc(altered,'get_personal_privacy_package',{p_request_id:receipt.request_id})).status,401,'changing claims without signature cannot authorize B');
  await db.query("update private.m5_privacy_requests set expires_at=now()-interval '1 second' where actor_id=$1 and request_id=$2",[sa.user.id,receipt.request_id]);
  assert.equal((await rpc(rightsSession,'get_personal_privacy_package',{p_request_id:receipt.request_id})).status,403,'expiry checked at delivery');
 }finally{
  await db.query('update private.m5_pilot_control set enabled=false,suspended=false');
  await db.query("update private.m5_invitations set state='revoked' where email=$1",[a.email]);
  await db.query('select private.m5_revoke_participant($1)',[sa.user.id]);await db.end();
 }
});
