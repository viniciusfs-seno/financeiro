import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setInterval,clearInterval} from 'node:timers';
import {connect} from '../../scripts/local-db.mjs';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';

test('S3 HTTP: timeout de lock controlado faz rollback, retry/replay e autorização atual preservam 500 fatos',async()=>{
 const auth=await readLocalAuth();
 async function session(){const user=await createLocalTestUser(auth),login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password}),signal:AbortSignal.timeout(15000)});assert.equal(login.status,200);return (await login.json()).access_token;}
 const a=await session(),b=await session();
 async function request(token,path,body){const response=await fetch(auth.url+path,{method:body===undefined?'GET':'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+(token??auth.publicKey),'Content-Type':'application/json',Prefer:'count=exact'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});return {status:response.status,data:await response.json(),count:Number(response.headers.get('content-range')?.split('/')[1])};}
 const rpc=(token,name,body)=>request(token,'/rest/v1/rpc/'+name,body);
 function ok(result,label){assert.equal(result.status,200,`${label}: HTTP ${result.status}, código ${result.data?.code??'omitido'}`);return result.data;}
 const onboard=token=>rpc(token,'complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Timeout fictício',p_timezone:'UTC',p_account_name:'Ativo fictício',p_opening_amount_minor:'100000',p_opening_on:'2020-01-01'});
 const f=ok(await onboard(a),'abertura A');ok(await onboard(b),'abertura B');
 ok(await rpc(a,'post_personal_movement',{p_request_id:randomUUID(),p_kind:'income',p_account_id:f.first_asset_account_id,p_destination_account_id:null,p_amount_minor:'77',p_effective_on:'2020-01-02',p_description:'Manual fictício preservado',p_category_id:null}),'manual');
 const payload={version:1,account_id:f.first_asset_account_id,file_digest:'a'.repeat(64),source_digest:'d'.repeat(64),parser:'s3:1:ofx:230',mapping:null,rows:Array.from({length:500},(_,i)=>({ordinal:i+1,decision:i%2?'income':'expense',date:'2020-02-02',amount_minor:String((i%2?1:-1)*(i+1)),description:'Fato fictício para rollback',external_id:'TIMEOUT-FICTICIO-'+i,entry_id:null,category_id:null,reason:null,distinct:false}))};
 payload.snapshot=ok(await rpc(a,'preview_personal_import',{p_data:payload}),'prévia');
 const created=ok(await rpc(a,'confirm_personal_import',{p_request_id:randomUUID(),p_data:payload}),'confirmar 500');
 const body={p_request_id:randomUUID(),p_batch_id:created.batch_id,p_reason:'Desfazer fictício após timeout',p_preview:false};
 async function count(table,select,filter=''){const result=await request(a,'/rest/v1/'+table+'?select='+select+'&limit=1'+filter);assert.ok([200,206].includes(result.status));assert.ok(Number.isSafeInteger(result.count));return result.count;}
 async function facts(){return {balance:ok(await rpc(a,'get_personal_account_snapshot',{}),'saldo').total_balance_minor,entries:await count('journal_entries','id'),claims:await count('import_claims','row_id'),active:await count('import_claims','row_id','&active=eq.true'),undos:await count('import_undos','batch_id')};}
 const before=await facts();assert.equal(before.entries,502);assert.equal(before.claims,500);assert.equal(before.active,500);assert.equal(before.undos,0);
 const lock=await connect();try{
  await lock.query('begin');const entry=created.rows.map(row=>row.entry_id).sort().at(-1);
  await lock.query("select pg_advisory_xact_lock(hashtextextended('financeiro:s1d:original:'||$1::uuid||':'||$2::uuid,0))",[f.space_id,entry]);
  // Deliberately block before compensation. This is an injected lock timeout,
  // NOT a reproduction or explanation of the historical dependency-query case.
  const pending=rpc(a,'undo_personal_import',body);let waiting=false,sampling=false;
  const observer=setInterval(async()=>{if(sampling||waiting)return;sampling=true;try{waiting=(await lock.query("select exists(select 1 from pg_stat_activity where usename='authenticator' and state='active' and query like '%undo_personal_import%' and wait_event_type='Lock' and wait_event='advisory') v")).rows[0].v;}finally{sampling=false;}},50);
  let timeout;try{timeout=await pending;}finally{clearInterval(observer);while(sampling)await new Promise(resolve=>setTimeout(resolve,10));}
  assert.equal(waiting,true,`espera advisory observada; resposta ${timeout.status}/${timeout.data?.code??'omitido'}`);assert.equal(timeout.status,500);assert.equal(timeout.data.code,'57014');assert.deepEqual(await facts(),before);
  assert.equal(ok(await rpc(a,'get_personal_import',{p_batch_id:created.batch_id}),'recibo após cancelamento').undone,false);
 }finally{await lock.query('rollback');await lock.end();}
 const alien=await rpc(b,'undo_personal_import',body);assert.equal(alien.status,400);assert.equal(alien.data.details,'RESOURCE_NOT_AVAILABLE');
 const anonymous=await rpc(null,'undo_personal_import',body);assert.equal(anonymous.status,401);
 const undone=ok(await rpc(a,'undo_personal_import',body),'retry após timeout');assert.equal(undone.reversals.length,500);assert.equal(new Set(undone.reversals.map(row=>row.reversal_entry_id)).size,500);
 const replay=ok(await rpc(a,'undo_personal_import',body),'replay');assert.equal(replay.replayed,true);assert.deepEqual(replay.reversals,undone.reversals);
 const after=await facts();assert.equal(after.balance,'100077');assert.equal(after.entries,1002);assert.equal(after.claims,500);assert.equal(after.active,0);assert.equal(after.undos,1);
 const foreignReplay=await rpc(b,'undo_personal_import',body);assert.equal(foreignReplay.status,400);assert.equal(foreignReplay.data.details,'RESOURCE_NOT_AVAILABLE');assert.equal((await rpc(null,'undo_personal_import',body)).status,401);
 assert.equal(ok(await rpc(b,'get_personal_account_snapshot',{}),'saldo B').total_balance_minor,'100000');
});
