import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';

test('S3 HTTP: confirmação, recuperação, regras e isolamento A/B/anon',async()=>{
 const auth=await readLocalAuth();
 async function request(path,token,body,method='POST'){
  const response=await fetch(auth.url+path,{method,headers:{apikey:auth.publicKey,Authorization:'Bearer '+(token??auth.publicKey),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  return {status:response.status,data:await response.json()};
 }
 const rpc=(method,token,body)=>request('/rest/v1/rpc/'+method,token,body);
 const users=[];
 for(let i=0;i<2;i++){
  const user=await createLocalTestUser(auth),login=await request('/auth/v1/token?grant_type=password',null,{email:user.email,password:user.password});assert.equal(login.status,200);
  const token=login.data.access_token;const f=await rpc('complete_personal_onboarding',token,{p_request_id:randomUUID(),p_space_name:'S3 HTTP fictício',p_timezone:'UTC',p_account_name:'Conta fictícia',p_opening_amount_minor:'0',p_opening_on:'2020-01-02'});assert.equal(f.status,200);users.push({token,...f.data});
 }
 const [a,b]=users,requestId=randomUUID();
 const d={version:1,account_id:a.first_asset_account_id,file_digest:'f'.repeat(64),parser:'s3:1:csv',source_digest:null,mapping:null,
  rows:[{ordinal:1,decision:'income',date:'2020-01-02',amount_minor:'100',description:'Crédito fictício HTTP',external_id:null,entry_id:null,category_id:null,reason:null,distinct:false}]};
 const preview=await rpc('preview_personal_import',a.token,{p_data:d});assert.equal(preview.status,200);d.snapshot=preview.data;
 const args={p_request_id:requestId,p_data:d};assert.equal((await rpc('confirm_personal_import',a.token,args)).status,200);
 const replay=await rpc('confirm_personal_import',a.token,args);assert.equal(replay.status,200);assert.equal(replay.data.replayed,true);
 assert.equal((await rpc('get_personal_account_snapshot',a.token,{})).data.total_balance_minor,'100');
 assert.equal((await rpc('get_personal_import',b.token,{p_batch_id:requestId})).data,null);
 assert.equal((await rpc('preview_personal_import',b.token,{p_data:d})).data.details,'RESOURCE_NOT_AVAILABLE');
 for(const [method,body] of [['preview_personal_import',{p_data:d}],['confirm_personal_import',args],['get_personal_import',{}],['undo_personal_import',{p_request_id:randomUUID(),p_batch_id:requestId,p_reason:'Fictício',p_preview:true}],['personal_import_rules',{}]])assert.equal((await rpc(method,null,body)).status,401,method);
 for(const table of ['import_batches','import_rows','import_claims','import_undos','classification_rule_versions']){
  assert.deepEqual((await request(`/rest/v1/${table}?space_id=eq.${a.space_id}`,b.token,undefined,'GET')).data,[]);
  for(const method of ['POST','PATCH','DELETE']){const result=await request(`/rest/v1/${table}?space_id=eq.${a.space_id}`,a.token,method==='DELETE'?undefined:{space_id:a.space_id},method);assert.ok([401,403].includes(result.status),`${table} ${method}: HTTP ${result.status}, code ${result.data.code}`);}
 }
 const category=await rpc('create_personal_category',a.token,{p_request_id:randomUUID(),p_kind:'income',p_name:'Categoria fictícia HTTP'});assert.equal(category.status,200);
 const ruleArgs={p_request_id:randomUUID(),p_rule_id:randomUUID(),p_data:{revision:'0',direction:'income',operator:'contains',pattern:'Crédito',category_id:category.data.category_id,priority:1,active:true,removed:false}};
 assert.equal((await rpc('personal_import_rules',a.token,ruleArgs)).status,200);assert.equal((await rpc('personal_import_rules',a.token,ruleArgs)).data.replayed,true);
 assert.deepEqual((await rpc('personal_import_rules',b.token,{})).data.items,[]);
 assert.equal((await rpc('personal_import_rules',b.token,{...ruleArgs,p_request_id:randomUUID()})).data.details,'RESOURCE_NOT_AVAILABLE');
 const undone=await rpc('undo_personal_import',a.token,{p_request_id:randomUUID(),p_batch_id:requestId,p_reason:'Desfazer fictício',p_preview:false});assert.equal(undone.status,200);
 assert.equal((await rpc('get_personal_account_snapshot',a.token,{})).data.total_balance_minor,'0');
});
