import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex');
test('S3 HTTP: desfazer 500 com histórico progressivo, observações e reconciliações ativas/inativas',async()=>{
 const auth=await readLocalAuth(),user=await createLocalTestUser(auth);
 const login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password}),signal:AbortSignal.timeout(15000)});
 assert.equal(login.status,200);const token=(await login.json()).access_token;
 async function request(path,body){
  const response=await fetch(auth.url+path,{method:body===undefined?'GET':'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'count=exact'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  return {status:response.status,data:await response.json(),count:Number(response.headers.get('content-range')?.split('/')[1])};
 }
 const rpc=(name,body)=>request('/rest/v1/rpc/'+name,body);
 function ok(result,label){assert.equal(result.status,200,`${label}: HTTP ${result.status}, código ${result.data?.code??'omitido'}`);return result.data;}
 const f=ok(await rpc('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Histórico fictício progressivo',p_timezone:'UTC',p_account_name:'Ativo fictício',p_opening_amount_minor:'100000',p_opening_on:'2020-01-01'}),'abertura');
 const row=(ordinal,amount,date,id)=>({ordinal,decision:amount[0]==='-'?'expense':'income',date,amount_minor:amount,description:'Histórico fictício',external_id:id,entry_id:null,category_id:null,reason:null,distinct:false});
 function payload(label,rows){return {version:1,account_id:f.first_asset_account_id,file_digest:digest('arquivo fictício '+label),source_digest:digest('fonte fictícia '+label),parser:'s3:1:ofx:230',mapping:null,rows};}
 async function confirm(data){data.snapshot=ok(await rpc('preview_personal_import',{p_data:data}),'prévia');return ok(await rpc('confirm_personal_import',{p_request_id:randomUUID(),p_data:data}),'confirmar');}
 const balance=async()=>ok(await rpc('get_personal_account_snapshot',{}),'saldo').total_balance_minor;
 const count=async(table,filter='')=>{const result=await request('/rest/v1/'+table+'?select='+(['import_claims','import_claim_reconciliations'].includes(table)?'row_id':'id')+'&limit=1'+filter);assert.ok([200,206].includes(result.status),'contagem '+table);assert.ok(Number.isSafeInteger(result.count));return result.count;};
 async function undo(batch,requestId=randomUUID(),preview=false){return rpc('undo_personal_import',{p_request_id:requestId,p_batch_id:batch,p_reason:'Desfazer fictício com histórico',p_preview:preview});}
 async function facts(){return {balance:await balance(),entries:await count('journal_entries'),claims:await count('import_claims'),active:await count('import_claims','&active=eq.true'),reconciliations:await count('import_claim_reconciliations')};}
 async function blocked(batch){const before=await facts();const result=await undo(batch);assert.deepEqual(await facts(),before);assert.equal(result.status,500);assert.equal(result.data.code,'55000');assert.equal(result.data.details,'IMPORT_DEPENDENCY_CONFLICT');}
 const manual=ok(await rpc('post_personal_movement',{p_request_id:randomUUID(),p_kind:'income',p_account_id:f.first_asset_account_id,p_destination_account_id:null,p_amount_minor:'123',p_effective_on:'2020-01-01',p_description:'Manual fictício preservado',p_category_id:null}),'manual');
 let history=0;
 for(const [generation,additional] of [0,100,400,500].entries()){
  if(additional){
   const rows=Array.from({length:additional},(_,i)=>row(i+1,String(-(1000+history+i)),`2020-0${generation+1}-02`,'HIST-FICTICIO-'+(history+i)));
   const data=payload('histórico '+generation,rows),original=await confirm(data);
   const overlap=await confirm({...data,file_digest:digest('sobreposição histórica '+generation),rows:rows.map((r,i)=>({...r,decision:'duplicate',entry_id:original.rows[i].entry_id}))});
   // Keep older observations active. Correct ten facts twice and explicitly
   // reconcile each effective substitute; alternate active and undone metadata.
   for(let i=0;i<10;i++){
    let entry=original.rows[i].entry_id;
    for(let step=0;step<2;step++)entry=ok(await rpc('correct_personal_movement',{p_request_id:randomUUID(),p_entry_id:entry,p_reason:'Correção fictícia encadeada',p_replacement:{version:1,kind:'expense',account_id:f.first_asset_account_id,destination_account_id:null,category_id:null,amount_minor:rows[i].amount_minor.slice(1),effective_on:rows[i].date,description:rows[i].description}}),'corrigir').replacement_entry_id;
    const reconciled=await confirm({...data,file_digest:digest('reconciliação '+generation+' '+i),rows:[{...rows[i],ordinal:1,decision:'link',entry_id:entry}]});
    if(i%2)ok(await undo(reconciled.batch_id),'desfazer vínculo histórico');
   }
   await blocked(original.batch_id);
   if(generation===2){const before=await facts();assert.deepEqual(ok(await undo(overlap.batch_id),'desfazer observação histórica').effects,[]);assert.deepEqual(await facts(),before);}
   history+=additional;
  }
  const before=await facts(),rows=Array.from({length:500},(_,i)=>row(i+1,String((i%2?-1:1)*(1000000+generation*1000+i)),'2021-01-02','ALVO-FICTICIO-'+generation+'-'+i));
  const data=payload('alvo '+generation,rows),created=await confirm(data);
  const observed=await confirm({...data,file_digest:digest('observação alvo '+generation),rows:rows.map((r,i)=>({...r,decision:'duplicate',entry_id:created.rows[i].entry_id}))});
  const repeated=await confirm({...data,file_digest:digest('observação repetida alvo '+generation),rows:rows.map((r,i)=>({...r,decision:'duplicate',entry_id:created.rows[i].entry_id}))});
  await blocked(created.batch_id);ok(await undo(repeated.batch_id),'desfazer observação repetida');await blocked(created.batch_id);
  ok(await undo(observed.batch_id),'desfazer observação');
  const preview=ok(await undo(created.batch_id,randomUUID(),true),'prévia desfazer');assert.equal(preview.effects.length,500);assert.equal(preview.reversals.length,0);
  const requestId=randomUUID(),start=performance.now(),undone=ok(await undo(created.batch_id,requestId),'desfazer 500');
  console.log('S3 histórico HTTP: anteriores',history,'desfazer 500 + COMMIT ms',Math.round(performance.now()-start));
  assert.equal(undone.reversals.length,500);assert.equal(undone.effects.length,500);assert.equal(new Set(undone.reversals.map(r=>r.reversal_entry_id)).size,500);
  const replay=ok(await undo(created.batch_id,requestId),'replay desfazer');assert.equal(replay.replayed,true);assert.deepEqual(replay.reversals,undone.reversals);
  const after=await facts();assert.equal(after.balance,before.balance);assert.equal(after.entries,before.entries+1000);assert.equal(after.claims,before.claims+500);assert.equal(after.active,before.active);assert.equal(after.reconciliations,before.reconciliations);
  const receipt=ok(await rpc('get_personal_import',{p_batch_id:created.batch_id}),'recibo');assert.equal(receipt.undone,true);assert.deepEqual(receipt.rows,created.rows);
  const summary=ok(await rpc('get_personal_period_summary',{p_from:'2021-01-02',p_to:'2021-01-02'}),'Panorama após desfazer');assert.equal(summary.income_minor,'0');assert.equal(summary.expense_minor,'0');
 }
 const manualStill=await request('/rest/v1/journal_entries?select=id&id=eq.'+manual.entry_id);ok(manualStill,'manual preservado');assert.equal(manualStill.data.length,1);
});
