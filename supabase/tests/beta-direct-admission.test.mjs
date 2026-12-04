import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {createLocalTestUser,readLocalAuth} from '../../scripts/local-auth.mjs';

test('private admission opens two places without invites and still requires a fresh session',async()=>{
 const db=await connect(), auth=await readLocalAuth();
 const [a,b,other]=await Promise.all([createLocalTestUser(auth),createLocalTestUser(auth),createLocalTestUser(auth)]);
 const call=(path,body,token)=>fetch(auth.url+path,{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json',
  ...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 const sign=async user=>{
  const res=await call('/auth/v1/token?grant_type=password',{email:user.email,password:user.password});
  assert.equal(res.status,200);
  return (await res.json()).access_token;
 };
 const access=(token)=>call('/rest/v1/rpc/confirm_beta_financial_access',{},token);
 const denied=async (token,error)=>{
  const response=await access(token);
  assert.equal(response.ok,false);
  if(error)assert.equal((await response.json()).message,error);
 };
 const {rows:[saved]}=await db.query('select hosted,enabled,suspended,revision from private.m5_pilot_control');
 try{
  await db.query('update private.m5_pilot_control set hosted=true,enabled=true,suspended=true');
  await db.query('select private.m5_arm_password_link(id) from unnest($1::uuid[]) f(id)',[[a.id,b.id]]);
  await db.query('update private.m5_initial_passwords set rotated_at=clock_timestamp(),fingerprint=null where user_id=$1',[a.id]);
  const old=await sign(b);
  const request=randomUUID(), targets=[a.id,b.id];
  const admit=(key,revision,ids)=>db.query('select private.m5_open_direct_pilot($1,$2,$3) as receipt',[key,revision,ids]);
  await assert.rejects(admit(randomUUID(),BigInt(saved.revision)+1n,targets),/CONTROL_REVISION_CONFLICT/);
  await assert.rejects(admit(randomUUID(),saved.revision,[a.id,other.id]),/DIRECT_ADMISSION_IDENTITY_NOT_READY/);
  assert.equal((await db.query('select suspended from private.m5_pilot_control')).rows[0].suspended,true);
  const {rows:[opened]}=await admit(request,saved.revision,targets);
  assert.equal(opened.receipt.admitted,2);
  assert.equal((await admit(request,saved.revision,[b.id,a.id])).rows[0].receipt.replayed,true);
  await assert.rejects(admit(request,saved.revision,[a.id,other.id]),/CONTROL_REQUEST_CONFLICT/);
  assert.equal((await db.query('select count(*)::int n from private.m5_participants where user_id=any($1::uuid[]) and invitation_id is null',[targets])).rows[0].n,2);
  assert.equal((await db.query('select count(*)::int n from private.m5_invitations where intended_user_id=any($1::uuid[])',[targets])).rows[0].n,0);
  const first=await sign(a);
  assert.equal((await access(first)).status,200);
  await denied(old,'PILOT_PASSWORD_CHANGE_REQUIRED');
  await denied(await sign(other),'PILOT_ACCESS_REQUIRED');
  await denied(undefined);
  assert.equal((await call('/rest/v1/rpc/m5_open_direct_pilot',{},first)).ok,false);
  await db.query('update private.m5_initial_passwords set rotated_at=clock_timestamp(),fingerprint=null where user_id=$1',[b.id]);
  await denied(old,'PILOT_PASSWORD_SIGN_IN_AGAIN');
  const second=await sign(b);
  assert.equal((await access(second)).status,200);
  const setup=(token,name)=>call('/rest/v1/rpc/complete_personal_onboarding',{
   p_request_id:randomUUID(),p_space_name:name,p_account_name:'Conta fictícia',p_timezone:'UTC',
   p_opening_on:'2020-01-01',p_opening_amount_minor:'0',
  },token);
  assert.equal((await setup(first,'Fictício A')).status,200);
  assert.equal((await setup(second,'Fictício B')).status,200);
  for(const [token,name] of [[first,'Fictício A'],[second,'Fictício B']]){
   const snapshot=await call('/rest/v1/rpc/get_personal_account_snapshot',{},token);
   assert.equal(snapshot.status,200);
   assert.equal((await snapshot.json()).space_name,name);
  }
  await db.query('select private.m5_revoke_participant($1)',[a.id]);
  await denied(first,'PILOT_ACCESS_REVOKED');
 }finally{
  for(const actor of [a,b])await db.query('select private.m5_revoke_participant($1)',[actor.id]);
  await db.query('update private.m5_pilot_control set hosted=$1,enabled=$2,suspended=$3,revision=$4',
   [saved.hosted,saved.enabled,saved.suspended,saved.revision]);
  await db.end();
 }
});
