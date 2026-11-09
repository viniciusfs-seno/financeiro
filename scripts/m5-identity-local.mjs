import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {connect} from './local-db.mjs';
import {readLocalAuth,createLocalTestUser} from './local-auth.mjs';
import {createLocalMailSink,deliverLocalInvitation} from './m5-mail-local.mjs';

export async function exerciseLocalIdentity(){
 const auth=await readLocalAuth(),db=await connect(),sink=await createLocalMailSink();let user;
 const check=(condition,code)=>{if(!condition)throw Error(code);};
 const endpoint=(path,body,token=auth.adminKey)=>fetch(auth.url+path,{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 try{
  user=await createLocalTestUser(auth); // Explicit local fixture, not external email verification.
  let r=await endpoint('/auth/v1/token?grant_type=password',{email:user.email,password:user.password},auth.publicKey);check(r.ok,'LOCAL_SIGNIN_FAILED');const session=await r.json();
  const invite=randomBytes(32).toString('hex');await db.query('select private.m5_issue_invitation($1,$2)',[user.email,invite]);
  await deliverLocalInvitation(sink.port,user.email,invite);
  const received=sink.messages.at(-1);check(received.to===user.email,'LOCAL_MAIL_WRONG_IDENTITY');
  const token=received.body.match(/Token de uso unico: ([a-f0-9]{64})/)?.[1];check(token===invite,'LOCAL_MAIL_TOKEN_MISMATCH');
  r=await endpoint('/rest/v1/rpc/accept_local_beta_invitation',{p_token:token},session.access_token);check(r.ok,'LOCAL_INVITATION_FAILED');
  check((await r.json()).accepted===true,'LOCAL_ACCEPTANCE_INVALID');
  r=await endpoint('/auth/v1/admin/generate_link',{type:'recovery',email:user.email});check(r.ok,'LOCAL_RECOVERY_GENERATION_FAILED');
  const recovery=await r.json();check(typeof recovery.hashed_token==='string'&&/^[a-f0-9]{56}$/.test(recovery.hashed_token),'LOCAL_RECOVERY_TOKEN_FORMAT');
  await deliverLocalInvitation(sink.port,user.email,recovery.hashed_token,'recovery');
  const recoveryToken=sink.messages.at(-1).body.match(/Token de uso unico: ([a-f0-9]{56})(?:\r\n|$)/)?.[1];
  r=await endpoint('/auth/v1/verify',{type:'recovery',token_hash:recoveryToken},auth.publicKey);check(r.ok,'LOCAL_RECOVERY_VERIFICATION_FAILED');const recovered=await r.json();
  check(recovered.user?.id===user.id,'LOCAL_RECOVERY_WRONG_IDENTITY');
  const newPassword=randomBytes(24).toString('base64url');
  r=await fetch(auth.url+'/auth/v1/user',{method:'PUT',headers:{apikey:auth.publicKey,Authorization:'Bearer '+recovered.access_token,'Content-Type':'application/json'},body:JSON.stringify({password:newPassword}),signal:AbortSignal.timeout(15000)});
  check(r.ok,'LOCAL_PASSWORD_RECOVERY_FAILED');
  r=await endpoint('/auth/v1/token?grant_type=password',{email:user.email,password:user.password},auth.publicKey);check(!r.ok,'LOCAL_OLD_PASSWORD_STILL_ACCEPTED');
  r=await endpoint('/auth/v1/token?grant_type=password',{email:user.email,password:newPassword},auth.publicKey);check(r.ok,'LOCAL_RECOVERED_SIGNIN_FAILED');const current=await r.json();
  await db.query('select private.m5_revoke_participant($1)',[user.id]);
  for(const stale of [session.access_token,current.access_token]){
   r=await endpoint('/rest/v1/rpc/get_personal_account_snapshot',{},stale);check(r.status===403,'LOCAL_REVOKED_JWT_ACCEPTED');
  }
  return {local_smtp:true,external_messages:0,mailbox_messages:sink.messages.length,invitation_accepted:true,
   recovery_verified:true,old_password_rejected:true,old_and_recovered_jwt_revoked:true,
   limitations:['synthetic confirmed identity fixture','operator-generated local recovery delivery simulation','no real provider or participant homologation']};
 }finally{
  if(user){await db.query('select private.m5_revoke_participant($1)',[user.id]);await db.query("update private.m5_invitations set state='revoked' where email=$1",[user.email]);}
  await sink.close();await db.end();
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await exerciseLocalIdentity()));}catch(e){
  console.error(e instanceof Error&&/^[A-Z_]+$/.test(e.message)?e.message:'M5_LOCAL_IDENTITY_EXERCISE_FAILED; sensitive response omitted');process.exitCode=1;
 }
}
