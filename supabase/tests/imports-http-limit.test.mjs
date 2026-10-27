import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';

test('S3 HTTP: 500 postagens e observações, desfazer, COMMIT e replay no limite vigente',async()=>{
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
 const period=()=>rpc('get_personal_period_summary',{p_from:'2020-01-02',p_to:'2020-01-02'});
 const beforeUndo=await period();assert.equal(beforeUndo.status,200);assert.equal(beforeUndo.data.income_minor,'450000000000000000');assert.equal(beforeUndo.data.expense_minor,'0');
 const entries=await request('/rest/v1/journal_entries?select=id');assert.equal(entries.status,200);assert.equal(entries.data.length,500);
 const lines=await request('/rest/v1/journal_lines?select=id');assert.equal(lines.status,200);assert.equal(lines.data.length,1000);
 // Exercise the new identity preview on 500 strong observations as well as money creation.
 const strong={...payload,file_digest:randomBytes(32).toString('hex'),source_digest:'b'.repeat(64),parser:'s3:1:ofx:102',snapshot:null,
  rows:payload.rows.map((row,i)=>({...row,decision:'duplicate',entry_id:first.data.rows[i].entry_id,external_id:'LIMITE-FICTICIO-'+i}))};
 const observations=[];
 for(const generation of ['first strong observation','overlapping strong observation']){
  strong.file_digest=randomBytes(32).toString('hex');const current=await rpc('preview_personal_import',{p_data:strong});assert.equal(current.status,200);strong.snapshot=current.data;
  const observedStart=performance.now(),observed=await rpc('confirm_personal_import',{p_request_id:randomUUID(),p_data:strong});assert.equal(observed.status,200,`500 ${generation} must fit unchanged timeout`);assert.equal(observed.data.rows.length,500);
  console.log('S3 HTTP 500:',generation,'+ COMMIT em ms',Math.round(performance.now()-observedStart));
  observations.push(observed.data.batch_id);
 }
 const claims=await request('/rest/v1/import_claims?select=row_id&source_digest=eq.'+'b'.repeat(64));assert.equal(claims.status,200);assert.equal(claims.data.length,500);
 assert.equal((await rpc('get_personal_account_snapshot',{})).data.total_balance_minor,'450000000000000000');
 assert.equal((await request('/rest/v1/journal_entries?select=id')).data.length,500);assert.equal((await request('/rest/v1/journal_lines?select=id')).data.length,1000);
 for(const batch of observations.reverse()){
  const undone=await rpc('undo_personal_import',{p_request_id:randomUUID(),p_batch_id:batch,p_reason:'Desfazer observações fictícias',p_preview:false});assert.equal(undone.status,200);assert.deepEqual(undone.data.effects,[]);
 }
 const undoId=randomUUID(),undoBody={p_request_id:undoId,p_batch_id:first.data.batch_id,p_reason:'Desfazer 500 criações fictícias',p_preview:false};
 const undoStart=performance.now(),undone=await rpc('undo_personal_import',undoBody);console.log('S3 HTTP 500: desfazer financeiro status',undone.status,'em ms',Math.round(performance.now()-undoStart));
 if(undone.status!==200){assert.equal((await rpc('get_personal_account_snapshot',{})).data.total_balance_minor,'450000000000000000');assert.equal((await request('/rest/v1/journal_entries?select=id')).data.length,500);}
 assert.equal(undone.status,200,`Desfazer 500 deve caber no limite vigente; código ${undone.data.code??'omitido'}`);assert.equal(undone.data.reversals.length,500);
 const undoReplay=await rpc('undo_personal_import',undoBody);assert.equal(undoReplay.status,200);assert.equal(undoReplay.data.replayed,true);assert.deepEqual(undoReplay.data.reversals,undone.data.reversals);
 assert.equal((await rpc('get_personal_account_snapshot',{})).data.total_balance_minor,'0');
 const afterUndo=await period();assert.equal(afterUndo.status,200,`Panorama após 500 estornos deve caber no timeout vigente; código ${afterUndo.data.code??'omitido'}`);
 assert.equal(afterUndo.data.income_minor,'0');assert.equal(afterUndo.data.expense_minor,'0');assert.equal(afterUndo.data.closing_balance_minor,'0');
 assert.equal((await request('/rest/v1/journal_entries?select=id')).data.length,1000);
 const page1=await request('/rest/v1/journal_lines?select=id&order=id&limit=1000'),page2=await request('/rest/v1/journal_lines?select=id&order=id&limit=1000&offset=1000');
 assert.equal(page1.status,200);assert.equal(page2.status,200);assert.equal(page1.data.length,1000);assert.equal(page2.data.length,1000);assert.equal(new Set([...page1.data,...page2.data].map(line=>line.id)).size,2000);
 assert.equal((await request('/rest/v1/journal_lines?select=id&offset=2000')).data.length,0);
 const old=await rpc('confirm_personal_import',{p_request_id:id,p_data:payload});assert.equal(old.status,200);assert.equal(old.data.replayed,true);assert.equal(old.data.undone,true);assert.deepEqual(old.data.rows,first.data.rows);
 assert.equal((await rpc('get_personal_account_snapshot',{})).data.total_balance_minor,'0');assert.equal((await request('/rest/v1/journal_entries?select=id&offset=1000')).data.length,0);
});
