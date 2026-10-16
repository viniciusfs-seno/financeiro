import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readLocalAuth, createLocalTestUser } from '../../scripts/local-auth.mjs';

test('S2 HTTP: operações/replay, prévia descartável, grants, isolamento A/B/anon e helpers privados',async()=>{
 const auth=await readLocalAuth();
 async function request(path,token,body,method=body===undefined?'GET':'POST') {
  const response=await fetch(auth.url+path,{method,headers:{apikey:auth.publicKey,Authorization:`Bearer ${token??auth.publicKey}`,'Content-Type':'application/json'},
   body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  return {status:response.status,data:await response.json()};
 }
 const rpc=(name,token,body)=>request('/rest/v1/rpc/'+name,token,body);
 const users=[];
 for(let i=0;i<2;i++) {
  const user=await createLocalTestUser(auth);
  const login=await request('/auth/v1/token?grant_type=password',null,{email:user.email,password:user.password});assert.equal(login.status,200);
  const token=login.data.access_token;
  const completed=await rpc('complete_personal_onboarding',token,{p_request_id:randomUUID(),p_space_name:'S2 HTTP fictício',p_timezone:'UTC',p_account_name:'Conta HTTP fictícia',p_opening_amount_minor:'100000',p_opening_on:'2020-01-02'});
  assert.equal(completed.status,200);users.push({token,...completed.data});
 }
 const [a,b]=users;
 const create={p_request_id:randomUUID(),p_card_id:null,p_expected_revision:'0',p_action:'create',p_data:{name:'Cartão HTTP fictício',closing_day:10,due_day:17}};
 const c=await rpc('mutate_personal_card',a.token,create);assert.equal(c.status,200,c.data.code);
 const purchase={p_request_id:randomUUID(),p_card_id:c.data.card_id,p_expected_revision:'1',p_action:'purchase',p_data:{amount_minor:'10000',effective_on:'2020-01-02',installment_count:3}};
 const preview=await rpc('preview_personal_card',a.token,purchase);assert.equal(preview.status,200,preview.data.code);
 assert.equal(preview.data.after.cards[0].agenda.net_liability_minor,'10000');
 assert.equal((await rpc('get_personal_cards',a.token,{})).data.cards[0].revision,'1');
 const p=await rpc('mutate_personal_card',a.token,purchase);assert.equal(p.status,200,p.data.code);
 const replay=await rpc('mutate_personal_card',a.token,purchase);assert.equal(replay.data.replayed,true);assert.equal(replay.data.transaction_id,p.data.transaction_id);
 const conflict=await rpc('mutate_personal_card',a.token,{...purchase,p_data:{...purchase.p_data,amount_minor:'9999'}});assert.equal(conflict.data.details,'IDEMPOTENCY_CONFLICT');
 const read=await rpc('get_personal_cards',a.token,{p_card_id:c.data.card_id,p_as_of:'2020-01-02',p_horizon:'2020-01-31'});
 assert.equal(read.data.card_obligations_minor,'3334');assert.equal(read.data.cash_minor,'100000');
 const maxCard=await rpc('mutate_personal_card',a.token,{...create,p_request_id:randomUUID(),p_data:{...create.p_data,name:'120 parcelas fictícias'}});
 assert.equal(maxCard.status,200,maxCard.data.code);
 const maximum={...purchase,p_request_id:randomUUID(),p_card_id:maxCard.data.card_id,p_data:{amount_minor:'12001',effective_on:'2020-01-02',installment_count:120}};
 const maxPreview=await rpc('preview_personal_card',a.token,maximum);assert.equal(maxPreview.status,200,maxPreview.data.code);
 const maxPosted=await rpc('mutate_personal_card',a.token,maximum);assert.equal(maxPosted.status,200,maxPosted.data.code);
 for(const table of ['credit_cards','card_operations','card_settings','card_cycle_versions','card_invoices','card_transactions','card_items','card_classifications','card_credit_audits']) {
  assert.deepEqual((await request(`/rest/v1/${table}?space_id=eq.${a.space_id}`,b.token)).data,[]);
  assert.equal((await request('/rest/v1/'+table,null)).status,401);
  for(const method of ['POST','PATCH','DELETE']) {
   const denied=await request(`/rest/v1/${table}?space_id=eq.${a.space_id}`,a.token,method==='DELETE'?undefined:{space_id:a.space_id},method);
   assert.ok([401,403].includes(denied.status),`${table}: ${method} ${denied.status}`);
  }
 }
 for(const name of ['mutate_personal_card','preview_personal_card']) {
  assert.equal((await rpc(name,null,purchase)).status,401);
  const denied=await rpc(name,b.token,{...purchase,p_request_id:randomUUID(),p_expected_revision:'2'});assert.equal(denied.data.details,'RESOURCE_NOT_AVAILABLE');
 }
 assert.equal((await rpc('get_personal_cards',null,{})).status,401);
 assert.equal((await rpc('get_personal_cards',b.token,{p_card_id:c.data.card_id})).data.details,'RESOURCE_NOT_AVAILABLE');
 assert.equal((await rpc('card_post',a.token,{})).status,404);
});
