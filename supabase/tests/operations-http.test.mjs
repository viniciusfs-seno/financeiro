import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readLocalAuth,createLocalTestUser } from '../../scripts/local-auth.mjs';

test('C1 HTTP: cinco escritas, recuperação pós-COMMIT, precisão e autorização A/B/anon',async()=>{
  const auth=await readLocalAuth();
  async function request(path,token,body,method=body===undefined?'GET':'POST') {
    const response=await fetch(auth.url+path,{method,headers:{apikey:auth.publicKey,
      Authorization:`Bearer ${token??auth.publicKey}`,'Content-Type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
    return {status:response.status,data:await response.json()};
  }
  const rpc=(name,token,body)=>request('/rest/v1/rpc/'+name,token,body);
  const users=[];
  for(let i=0;i<2;i++) {
    const user=await createLocalTestUser(auth);
    const login=await request('/auth/v1/token?grant_type=password',null,{email:user.email,password:user.password});
    assert.equal(login.status,200,'Autenticação fictícia local');const token=login.data.access_token;
    const completed=await rpc('complete_personal_onboarding',token,{p_request_id:randomUUID(),p_space_name:'C1 HTTP fictício',
      p_timezone:'UTC',p_account_name:'Conta HTTP fictícia',p_opening_amount_minor:'0',p_opening_on:'2020-01-02'});
    assert.equal(completed.status,200);users.push({token,...completed.data});
  }
  const [a,b]=users;
  const categoryArgs={p_request_id:randomUUID(),p_kind:'income',p_name:'Categoria HTTP fictícia'};
  const category=await rpc('create_personal_category',a.token,categoryArgs);assert.equal(category.status,200);
  const accountArgs={p_request_id:randomUUID(),p_name:'Outra conta fictícia',p_opening_amount_minor:'900000000000000',p_opening_on:'2020-01-02'};
  const account=await rpc('create_personal_asset_account',a.token,accountArgs);assert.equal(account.status,200);
  const m={p_request_id:randomUUID(),p_kind:'income',p_account_id:a.first_asset_account_id,p_destination_account_id:null,
    p_amount_minor:'900000000000000',p_effective_on:'2020-01-02',p_description:'HTTP fictício',p_category_id:category.data.category_id};
  for(let i=0;i<10;i++) assert.equal((await rpc('post_personal_movement',a.token,{...m,p_request_id:randomUUID()})).status,200);
  const written=await rpc('post_personal_movement',a.token,{...m,p_amount_minor:'1'});assert.equal(written.status,200);
  // Recover by receipt in a new HTTP call, independently of the write response.
  const receiptArgs={p_operation:'movement_post',p_request_id:m.p_request_id};
  const receipt=await rpc('get_personal_operation_receipt',a.token,receiptArgs);
  assert.equal(receipt.data.state,'found');assert.equal(receipt.data.result.entry_id,written.data.entry_id);
  const replay=await rpc('post_personal_movement',a.token,{...m,p_amount_minor:'1'});
  assert.equal(replay.status,200);assert.equal(replay.data.replayed,true);assert.equal(replay.data.revision,'1');
  const s=await rpc('get_personal_account_snapshot',a.token,{});
  assert.equal(s.data.total_balance_minor,'9900000000000001');
  const lines=await request(`/rest/v1/journal_lines?entry_id=eq.${written.data.entry_id}`,a.token);
  assert.equal(lines.data.length,2); // persisted amounts are tested exactly via snapshot/SQL
  const classificationArgs={p_request_id:randomUUID(),p_entry_id:written.data.entry_id,p_category_id:null,p_expected_revision:'1',p_reason:'Remoção fictícia HTTP'};
  const classification=await rpc('classify_personal_movement',a.token,classificationArgs);
  assert.equal(classification.status,200);assert.equal(classification.data.revision,'2');
  const archiveArgs={p_request_id:randomUUID(),p_category_id:category.data.category_id};
  assert.equal((await rpc('archive_personal_category',a.token,archiveArgs)).status,200);
  assert.equal((await rpc('create_personal_category',a.token,categoryArgs)).data.replayed,true);
  assert.equal((await rpc('get_personal_operation_receipt',b.token,receiptArgs)).data.state,'not_found');
  for(const table of ['categories','line_category_events','personal_operation_receipts']) {
    assert.deepEqual((await request(`/rest/v1/${table}?space_id=eq.${a.space_id}`,b.token)).data,[]);
    assert.equal((await request(`/rest/v1/${table}`,null)).status,401);
    for(const method of ['POST','PATCH','DELETE']) {
      const result=await request(`/rest/v1/${table}?space_id=eq.${a.space_id}`,a.token,method==='DELETE'?undefined:{space_id:a.space_id},method);
      assert.ok([401,403].includes(result.status),`${table} ${method}: HTTP ${result.status}, código ${result.data.code}`);
    }
  }
  for(const [name,args] of [['create_personal_category',categoryArgs],['create_personal_asset_account',accountArgs],
    ['post_personal_movement',{...m,p_amount_minor:'1'}],['classify_personal_movement',classificationArgs],
    ['archive_personal_category',archiveArgs],['get_personal_operation_receipt',receiptArgs]])
    assert.equal((await rpc(name,null,args)).status,401);
  for(const [name,args] of [['post_personal_movement',{...m,p_request_id:randomUUID(),p_category_id:null}],
    ['classify_personal_movement',{...classificationArgs,p_request_id:randomUUID()}],
    ['archive_personal_category',{...archiveArgs,p_request_id:randomUUID()}]]) {
    const result=await rpc(name,b.token,args);assert.equal(result.data.details,'RESOURCE_NOT_AVAILABLE');
  }
  const final=await rpc('get_personal_account_snapshot',a.token,{});assert.equal(final.data.total_balance_minor,s.data.total_balance_minor);
});
