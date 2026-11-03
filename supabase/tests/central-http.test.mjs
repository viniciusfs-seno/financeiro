import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';
test('Central HTTP: closed JSON types, actual commit/replay, A/B/anonymous and exact origin lookup',async()=>{
 const local=await readLocalAuth();
 async function user(){const u=await createLocalTestUser(local),r=await fetch(local.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:local.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:u.email,password:u.password}),signal:AbortSignal.timeout(15000)});assert.equal(r.status,200);const token=(await r.json()).access_token;
  const call=async(method,body)=>{const r=await fetch(local.url+'/rest/v1/rpc/'+method,{method:'POST',headers:{apikey:local.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});return{status:r.status,data:await r.json()};};
  const ok=async(m,p)=>{const r=await call(m,p);assert.equal(r.status,200,`${m}: ${r.data?.code??r.status}; body omitted`);return r.data;};
  const f=await ok('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Central HTTP fictícia',p_timezone:'UTC',p_account_name:'Conta fictícia',p_opening_amount_minor:'0',p_opening_on:'2020-01-01'});return{call,ok,f};
 }
 const a=await user(),b=await user(),data={terms:{name:'Avulsa HTTP fictícia',payment:{medium:'bank',account_id:a.f.first_asset_account_id,card_id:null},category_id:null,forecast:{mode:'estimated',amount_minor:'10000'}},due_on:'2026-11-10',due:{mode:'unknown',amount_minor:null},reason:'Intenção HTTP explícita'},expected={space_revision:'0',entity_revision:'0'};
 for(const bad of [{...data,due_on:'2026-11-10T12:00:00Z'},{...data,due_on:20261110},{...data,extra:true},{...data,terms:{...data.terms,forecast:{mode:'fixed',amount_minor:10000}}}]){
  const r=await a.call('preview_personal_central_command',{p_action:'create',p_obligation_id:null,p_data:bad,p_expected:expected});assert.equal(r.status,400);assert.equal(r.data.code,'22023');
 }
 const review=await a.ok('preview_personal_central_command',{p_action:'create',p_obligation_id:null,p_data:data,p_expected:expected}),request=randomUUID(),body={p_request_id:request,p_action:'create',p_obligation_id:null,p_data:data,p_expected:expected,p_review:review};
 const made=await a.ok('mutate_personal_payable',body);assert.equal(made.replayed,false);assert.deepEqual(await a.ok('mutate_personal_payable',body),{...made,replayed:true});
 const changed={...data,reason:'Intenção divergente'},changedReview={...review,arguments:{...review.arguments,data:{...review.arguments.data,reason:changed.reason}}};
 const conflict=await a.call('mutate_personal_payable',{...body,p_data:changed,p_review:changedReview});assert.equal(conflict.status,409);assert.equal(conflict.data.message,'CENTRAL_IDEMPOTENCY_CONFLICT');
 const v=await a.ok('get_personal_payable',{p_obligation_id:made.obligation_id,p_cutoff:null});assert.equal(v.attendance.state,'pending');assert.equal(v.obligation.due_minor,null);
 const other=await b.call('get_personal_payable',{p_obligation_id:made.obligation_id,p_cutoff:null});assert.equal(other.status,400);assert.equal(other.data.message,'CENTRAL_RESOURCE_NOT_AVAILABLE');
 assert.equal((await b.ok('get_personal_payables',{})).items.length,0);
 const anonymous=await fetch(local.url+'/rest/v1/rpc/get_personal_central_context',{method:'POST',headers:{apikey:local.publicKey,'Content-Type':'application/json'},body:'{}'});assert.ok([401,403].includes(anonymous.status));
 const foreign=await b.call('get_personal_central_receipt',{p_request_id:request});assert.equal(foreign.status,400);
 const origins=await a.ok('get_personal_central_origins',{p_kind:'bank',p_ids:[]});assert.deepEqual(origins.items,[]);assert.equal(origins.complete,true);
 const invalid=await a.call('get_personal_central_origins',{p_kind:'bank',p_ids:[123]});assert.equal(invalid.status,400);assert.equal(invalid.data.code,'22023');
});
