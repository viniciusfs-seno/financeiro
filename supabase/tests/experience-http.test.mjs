import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';
const defaults={theme:'system',discreet:false,motion:'system',density:'comfortable',motivation:false,shortcuts:['central','movement','panorama','planning','calendar','recurrence','payable']};
async function setup(){const db=await connect();await db.end();const auth=await readLocalAuth();
 async function user(){const u=await createLocalTestUser(auth);const r=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:u.email,password:u.password})});if(!r.ok)throw Error('Synthetic Auth failed; response omitted');const token=(await r.json()).access_token;
  async function rpc(name,body={},override=token){const response=await fetch(auth.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+override,'Content-Type':'application/json'},body:JSON.stringify(body)});return{status:response.status,ok:response.ok,data:await response.json()};}
  const first=await rpc('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'M4 fictício',p_timezone:'UTC',p_account_name:'Conta M4 fictícia',p_opening_amount_minor:'0',p_opening_on:'2020-01-01'});assert.equal(first.ok,true);return{...u,rpc};
 }
 return{auth,user};
}
test('M4 HTTP: JWT A/B/anonymous isolation and exact replay without financial writes',async()=>{
 const {auth,user}=await setup(),a=await user(),b=await user();const before=await a.rpc('get_personal_account_snapshot');const request={request_id:randomUUID(),expected_revision:'0',preferences:{...defaults,theme:'dark',discreet:true}};
 const first=await a.rpc('set_personal_experience_preferences',{p_input:request});assert.equal(first.status,200);assert.equal(first.data.revision,'1');assert.equal(first.data.replayed,false);
 const own=await a.rpc('get_personal_experience_preferences');assert.equal(own.data.user_id,a.id);assert.equal(own.data.preferences.discreet,true);
 const other=await b.rpc('get_personal_experience_preferences');assert.equal(other.data.user_id,b.id);assert.equal(other.data.revision,'0');assert.equal(other.data.preferences.discreet,false);
 const replay=await a.rpc('set_personal_experience_preferences',{p_input:request});assert.equal(replay.status,200);assert.equal(replay.data.replayed,true);assert.equal(replay.data.revision,'1');
 const divergent=await a.rpc('set_personal_experience_preferences',{p_input:{...request,preferences:defaults}});assert.equal(divergent.status,409);assert.equal(divergent.data.details,'PREFERENCES_REQUEST_CONFLICT');
 for(const name of ['get_personal_experience_preferences','set_personal_experience_preferences']){const anon=await a.rpc(name,name.startsWith('set_')?{p_input:request}:{},auth.publicKey);assert.equal(anon.ok,false);assert.equal([401,403].includes(anon.status),true);}
 const invalid=await a.rpc('get_personal_experience_preferences',{},'invalid-synthetic-token');assert.equal(invalid.status,401);
 const after=await a.rpc('get_personal_account_snapshot');assert.equal(after.data.total_balance_minor,before.data.total_balance_minor);
});
test('M4 HTTP: raw JSON coercions, extra owner fields and incomplete shortcuts are rejected',async()=>{
 const {user}=await setup(),a=await user();const request={request_id:randomUUID(),expected_revision:'0',preferences:defaults};
 const cases=[{...request,expected_revision:0},{...request,user_id:randomUUID()},{...request,preferences:{...defaults,discreet:'false'}},{...request,preferences:{...defaults,motivation:1}},{...request,preferences:{...defaults,theme:['dark']}},{...request,preferences:{...defaults,shortcuts:['central']}}];
 for(const p_input of cases){const r=await a.rpc('set_personal_experience_preferences',{p_input});assert.equal(r.status,400);assert.equal(r.data.code,'22023');}
 assert.equal((await a.rpc('get_personal_experience_preferences')).data.revision,'0');
});
