import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {createLocalTestUser,readLocalAuth} from '../../scripts/local-auth.mjs';
import {handleMuse} from '../functions/_shared/muse-api.ts';

test('Muse keys: new ones expire, older ones do not, a password change revokes, signing in does not',async()=>{
 const db=await connect(),auth=await readLocalAuth();
 const user=await createLocalTestUser(auth);
 const api=async(path,{token,body,method='POST'}={})=>{const res=await fetch(auth.url+path,{method,signal:AbortSignal.timeout(20000),
  headers:{apikey:auth.publicKey,'Content-Type':'application/json',...(token&&{Authorization:'Bearer '+token})},body:JSON.stringify(body??{})});
  return {status:res.status,data:await res.json()};};
 const sign=async password=>(await api('/auth/v1/token?grant_type=password',{body:{email:user.email,password}})).data.access_token;
 const token=await sign(user.password);
 const rpc=(name,body)=>api('/rest/v1/rpc/'+name,{token,body});
 const done=await rpc('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Muse validade fictício',
  p_timezone:'UTC',p_account_name:'Conta corrente',p_opening_amount_minor:'0',p_opening_on:'2026-01-02'});
 assert.equal(done.status,200);
 const create=async()=>(await rpc('create_integration_client',{p_request_id:randomUUID(),p_label:'Muse',
  p_default_account_id:done.data.first_asset_account_id})).data;
 const uses=async key=>(await handleMuse(new globalThis.Request('https://financeiro.invalid/functions/v1/muse-api/categories',
  {headers:{Authorization:'Bearer '+key.token}}),{url:auth.url,serviceKey:auth.adminKey})).status;
 const listed=async id=>(await rpc('list_integration_clients')).data.items.find(c=>c.id===id);

 const fresh=await create(),legacy=await create();
 const days=(new Date((await listed(fresh.client_id)).expires_at)-Date.now())/86400000;
 assert(days>89.9&&days<=90,String(days));
 // A key from before the migration has no expiry and keeps working.
 await db.query('update private.integration_clients set expires_at=null where id=$1',[legacy.client_id]);
 assert.equal(await uses(fresh),200);assert.equal(await uses(legacy),200);
 await db.query(`update private.integration_clients set expires_at=clock_timestamp()-interval '1 second' where id=$1`,[fresh.client_id]);
 assert.equal(await uses(fresh),401);assert.equal(await uses(legacy),200);
 // The personal export still recognizes the changed table.
 await db.query('select private.m5_export_snapshot($1,null)',[user.id]);

 // Signing in again must not touch keys (Auth may rewrite the user row on sign-in).
 await sign(user.password);
 assert.equal(await uses(legacy),200);
 const changed=await api('/auth/v1/user',{token,method:'PUT',body:{password:'Outra-senha-ficticia-0987!'}});
 assert.equal(changed.status,200,JSON.stringify(changed.data.msg??''));
 assert.equal(await uses(legacy),401);
 assert((await db.query('select revoked_at from private.integration_clients where id=$1',[legacy.client_id])).rows[0].revoked_at);
 await db.end();
});
