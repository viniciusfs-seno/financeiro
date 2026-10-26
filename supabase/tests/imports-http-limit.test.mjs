import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';

test('S3 HTTP: 500 postagens cabem no limite vigente da API, COMMIT atômico e replay sem duplicação',async()=>{
 const auth=await readLocalAuth(),user=await createLocalTestUser(auth);
 const login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password}),signal:AbortSignal.timeout(15000)});
 assert.equal(login.status,200);const token=(await login.json()).access_token;
 async function request(path,body){
  const response=await fetch(auth.url+path,{method:body===undefined?'GET':'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  return {status:response.status,data:await response.json()};
 }
 const rpc=(name,body)=>request('/rest/v1/rpc/'+name,body);
 const opened=await rpc('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Limite HTTP fictício',p_timezone:'UTC',p_account_name:'Conta fictícia',p_opening_amount_minor:'0',p_opening_on:'2020-01-02'});assert.equal(opened.status,200);
 const payload={version:1,account_id:opened.data.first_asset_account_id,file_digest:randomBytes(32).toString('hex'),source_digest:null,parser:'s3:1:csv',mapping:null,rows:Array.from({length:500},(_,i)=>({ordinal:i+1,decision:'income',date:'2020-01-02',amount_minor:'900000000000000',description:'Limite HTTP fictício',external_id:null,entry_id:null,category_id:null,reason:null,distinct:false}))};
 const preview=await rpc('preview_personal_import',{p_data:payload});assert.equal(preview.status,200);payload.snapshot=preview.data;
 const id=randomUUID(),start=performance.now();const first=await rpc('confirm_personal_import',{p_request_id:id,p_data:payload});
 assert.equal(first.status,200,`Confirmação de 500 deve concluir no timeout vigente; código ${first.data.code??'omitido'}`);
 console.log('S3 HTTP 500: confirmação + COMMIT em ms',Math.round(performance.now()-start));
 assert.equal(first.data.rows.length,500);assert.equal(new Set(first.data.rows.map(r=>r.entry_id)).size,500);
 const repeated=await rpc('confirm_personal_import',{p_request_id:id,p_data:payload});assert.equal(repeated.status,200);assert.equal(repeated.data.replayed,true);
 assert.deepEqual(repeated.data.rows,first.data.rows);
 const conflict=await rpc('confirm_personal_import',{p_request_id:id,p_data:{...payload,rows:[{...payload.rows[0],description:'Divergente'},...payload.rows.slice(1)]}});assert.equal(conflict.status,409);assert.equal(conflict.data.details,'IDEMPOTENCY_CONFLICT');
 const snapshot=await rpc('get_personal_account_snapshot',{});assert.equal(snapshot.status,200);assert.equal(snapshot.data.total_balance_minor,'450000000000000000');
 const entries=await request('/rest/v1/journal_entries?select=id');assert.equal(entries.status,200);assert.equal(entries.data.length,500);
 const lines=await request('/rest/v1/journal_lines?select=id');assert.equal(lines.status,200);assert.equal(lines.data.length,1000);
});
