import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {createLocalTestUser,readLocalAuth} from '../../scripts/local-auth.mjs';
import {handleMuse} from '../functions/_shared/muse-api.ts';

test('only the two listed people read or write; a third account reaches nothing',async()=>{
 const db=await connect(),auth=await readLocalAuth();
 const [a,b,third]=await Promise.all([createLocalTestUser(auth),createLocalTestUser(auth),createLocalTestUser(auth)]);
 const api=(path,{token,body,method='POST'}={})=>fetch(auth.url+path,{method,signal:AbortSignal.timeout(20000),
  headers:{apikey:auth.publicKey,'Content-Type':'application/json',...(token&&{Authorization:'Bearer '+token})},
  ...(method==='POST'&&{body:JSON.stringify(body??{})})});
 const sign=async user=>{const res=await api('/auth/v1/token?grant_type=password',{body:{email:user.email,password:user.password}});
  assert.equal(res.status,200);return (await res.json()).access_token;};
 const rpc=(name,token,body)=>api('/rest/v1/rpc/'+name,{token,body});
 const hook=async()=>(await db.query(`select public.hook_before_user_created('{}'::jsonb) r`)).rows[0].r;
 const {rows:[saved]}=await db.query('select hosted,enabled,suspended,revision from private.m5_pilot_control');
 try{
  assert.deepEqual(await hook(),{},'sem piloto ligado o gancho não interfere');
  await db.query('update private.m5_pilot_control set hosted=true,enabled=true,suspended=true');
  await db.query('select private.m5_arm_password_link(id) from unnest($1::uuid[]) f(id)',[[a.id,b.id]]);
  await db.query('update private.m5_initial_passwords set rotated_at=clock_timestamp(),fingerprint=null where user_id=any($1::uuid[])',[[a.id,b.id]]);
  await db.query('select private.m5_open_direct_pilot($1,$2,$3)',[randomUUID(),saved.revision,[a.id,b.id]]);

  const spaces=[];
  for(const [user,name] of [[a,'Fictício A'],[b,'Fictício B']]){
   user.token=await sign(user);
   assert.equal((await rpc('confirm_beta_financial_access',user.token)).status,200);
   const done=await rpc('complete_personal_onboarding',user.token,{p_request_id:randomUUID(),p_space_name:name,
    p_account_name:'Conta fictícia',p_timezone:'UTC',p_opening_on:'2020-01-01',p_opening_amount_minor:'0'});
   assert.equal(done.status,200);spaces.push(await done.json());
   assert.equal((await rpc('get_personal_account_snapshot',user.token)).status,200);
  }
  // The WhatsApp key of a listed person keeps working.
  const created=await (await rpc('create_integration_client',a.token,{p_request_id:randomUUID(),p_label:'Muse',
   p_default_account_id:spaces[0].first_asset_account_id})).json();
  const muse=await handleMuse(new globalThis.Request('https://financeiro.invalid/functions/v1/muse-api/categories',
   {headers:{Authorization:'Bearer '+created.token}}),{url:auth.url,serviceKey:auth.adminKey});
  assert.equal(muse.status,200);

  // The third account may exist and hold a session, yet every table and every RPC refuses it.
  const intruder=await sign(third);
  const {rows:tables}=await db.query(`select table_name from information_schema.tables where table_schema='public' order by 1`);
  assert(tables.length>10);
  for(const {table_name} of tables){
   const res=await api(`/rest/v1/${table_name}?select=*&limit=1`,{token:intruder,method:'GET'});
   assert.equal((await res.json()).message,'PILOT_ACCESS_REQUIRED',table_name);
  }
  const {rows:functions}=await db.query(`select p.proname name,coalesce(p.proargnames[1:p.pronargs],'{}') args
   from pg_proc p where p.pronamespace='public'::regnamespace and p.prorettype<>'trigger'::regtype
   and has_function_privilege('authenticated',p.oid,'execute') and p.proname<>'m5_request_gate' order by 1`);
  assert(functions.length>50);
  for(const {name,args} of functions){
   const res=await rpc(name,intruder,Object.fromEntries(args.map(arg=>[arg,null])));
   // Accepting an invitation is the one call the gate lets through; without one it still refuses.
   assert.equal((await res.json()).message,name==='accept_local_beta_invitation'?'INVITATION_UNAVAILABLE':'PILOT_ACCESS_REQUIRED',name);
  }
  // No public door to create a fourth account.
  const email=`fora-${randomUUID()}@example.invalid`;
  for(const [path,body] of [['/auth/v1/signup',{email,password:'Senha-ficticia-0987!'}],
    ['/auth/v1/otp',{email,create_user:true}],['/auth/v1/signup',{}]]){
   assert(!(await api(path,{body})).ok,path);
  }
  assert.equal((await db.query('select count(*)::int n from auth.users where email=$1',[email])).rows[0].n,0);
  assert.equal((await hook()).error.http_code,403);
  const {rows:[acl]}=await db.query(`select has_function_privilege('anon',f,'execute') anon,has_function_privilege('authenticated',f,'execute') auth,
   has_function_privilege('supabase_auth_admin',f,'execute') admin from (select 'public.hook_before_user_created(jsonb)'::regprocedure f) x`);
  assert.deepEqual(acl,{anon:false,auth:false,admin:true});
  // Both listed people still read after all of the above.
  for(const user of [a,b])assert.equal((await rpc('get_personal_account_snapshot',user.token)).status,200);
 }finally{
  for(const actor of [a,b])await db.query('select private.m5_revoke_participant($1)',[actor.id]);
  await db.query('update private.m5_pilot_control set hosted=$1,enabled=$2,suspended=$3,revision=$4',
   [saved.hosted,saved.enabled,saved.suspended,saved.revision]);
  await db.end();
 }
});
