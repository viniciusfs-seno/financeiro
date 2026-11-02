import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {connect} from '../../scripts/local-db.mjs';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';
import {auth,tx,fixture,terms,schedule,preview,invocation} from './helpers/recurrence.mjs';

test('M1 HTTP recuperação: resposta perdida, 40001 injetado e timeout real não duplicam comandos',async t=>{
 const local=await readLocalAuth(),user=await createLocalTestUser(local);const technical=await connect();
 const login=await fetch(local.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:local.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password}),signal:AbortSignal.timeout(15000)});
 assert.equal(login.status,200);const token=(await login.json()).access_token;
 const headers={apikey:local.publicKey,Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
 const rpc=async(name,body)=>{const r=await fetch(local.url+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});return {status:r.status,data:await r.json()};};
 const ok=async(name,body)=>{const r=await rpc(name,body);assert.equal(r.status,200,`${name}: ${r.data?.code??r.status}`);return r.data;};
 try{
 const f=await ok('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Recuperação fictícia',p_timezone:'UTC',p_account_name:'Conta fictícia',p_opening_amount_minor:'0',p_opening_on:'2020-01-01'});
 async function prepared(){const args={p_terms:terms({account:f.first_asset_account_id}),p_schedule:schedule};const list=await ok('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100});
 const expected={space_revision:list.space_revision,series_revision:null,occurrence_revision:null};const review=await ok('preview_personal_recurrence_command',{p_command:'C01',p_arguments:args,p_expected:expected});return {p_request_id:randomUUID(),p_expected:expected,p_review:review,...args};}
 await t.test('transporte interrompido DEPOIS do COMMIT; UUID/payload original recupera um único recibo',async()=>{
  const body=await prepared();let count=0,committed=false;
  const proxy=createServer(async(_request,response)=>{count++;try{const r=await rpc('create_personal_recurrence',body);committed=r.status===200;response.destroy();}catch{response.destroy();}});
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
  try{await assert.rejects(fetch(`http://127.0.0.1:${proxy.address().port}`,{method:'POST',body:'local-fixture',signal:AbortSignal.timeout(15000)}),TypeError);}
  finally{await new Promise(resolve=>proxy.close(resolve));}
  assert.equal(count,1);assert.equal(committed,true);const recovered=await ok('create_personal_recurrence',body);assert.equal(recovered.replayed,true);
  const stored=await ok('get_personal_recurrence_receipt',{p_request_id:body.p_request_id});assert.deepEqual(recovered,{...stored,replayed:true});
  assert.equal((await technical.query('select count(*)::int n from public.recurrence_operation_receipts where space_id=$1 and request_id=$2',[f.space_id,body.p_request_id])).rows[0].n,1);
 });
 await t.test('40001 controlado na guarda diferida propaga falha HTTP; rollback e retry original após remover a falha',async()=>{
  const body=await prepared();
  await technical.query(`create function private.test_m1_serialization() returns trigger language plpgsql set search_path='' as $$begin
   if new.request_id='${body.p_request_id}'::uuid then raise exception 'TEST_SERIALIZATION_FAILURE' using errcode='40001';end if;return null;end$$;
   revoke all on function private.test_m1_serialization() from public,anon,authenticated,service_role;
   create constraint trigger test_m1_serialization after insert on private.recurrence_operation_manifests deferrable initially deferred for each row execute function private.test_m1_serialization()`);
  try{const failed=await rpc('create_personal_recurrence',body);assert.equal(failed.data.code,'40001');assert.equal(failed.data.message,'TEST_SERIALIZATION_FAILURE');}
  finally{await technical.query('drop trigger test_m1_serialization on private.recurrence_operation_manifests;drop function private.test_m1_serialization()');}
  assert.equal((await rpc('get_personal_recurrence_receipt',{p_request_id:body.p_request_id})).data.code,'22023');
  assert.equal((await ok('create_personal_recurrence',body)).replayed,false);
  assert.equal((await ok('create_personal_recurrence',body)).replayed,true);
 });
 await t.test('57014 real: espera no mutex do pedido respeita 8s, não persiste e permite recuperação original',async()=>{
  const body=await prepared();await technical.query('begin');
  await technical.query("select pg_advisory_xact_lock(hashtextextended('financeiro:s4a:request:'||$1::text||':'||$2::text,0))",[f.space_id,body.p_request_id]);
  try{const failed=await rpc('create_personal_recurrence',body);assert.equal(failed.data.code,'57014');}
  finally{await technical.query('rollback');}
  assert.equal((await rpc('get_personal_recurrence_receipt',{p_request_id:body.p_request_id})).data.code,'22023');
  assert.equal((await ok('create_personal_recurrence',body)).replayed,false);
 });
 }finally{await technical.query('rollback');await technical.query('drop trigger if exists test_m1_serialization on private.recurrence_operation_manifests;drop function if exists private.test_m1_serialization()');await technical.end();}
});

test('M1 recuperação SQL: detector 40P01 real e recusa de isolamento com snapshot fixo',async()=>{
 const setup=await connect(),a=await connect(),b=await connect();try{const f=await fixture(setup);const args={p_terms:terms(f),p_schedule:schedule};const p=await preview(setup,f,'C01',args);
 const ia=randomUUID(),ib=randomUUID();
 for(const db of [a,b]){await db.query('begin');await db.query("set local statement_timeout='8s'");await auth(db,f.user);}
 const lock=(db,id)=>db.query("select pg_advisory_xact_lock(hashtextextended('financeiro:s4a:request:'||$1::text||':'||$2::text,0))",[f.space,id]);
 // Deliberately inverted EXTERNAL locks inject a detector failure. This is NOT
 // evidence that the supported L00-L09 acquisition order naturally deadlocks.
 await lock(a,ib);await lock(b,ia);
 const attempt=async(db,id)=>{try{const r=(await db.query(invocation('C01',args,p,id))).rows[0].r;await db.query('commit');return {receipt:r};}catch(error){await db.query('rollback');return {error};}};
 const results=await Promise.all([attempt(a,ia),attempt(b,ib)]);assert.equal(results.filter(x=>x.error?.code==='40P01').length,1);assert.equal(results.filter(x=>x.receipt).length,1);
 const loser=results[0].error?ia:ib;
 await assert.rejects(tx(setup,f.user,()=>setup.query(invocation('C01',args,p,loser))),{code:'55000',message:'S4_REVIEW_CONFLICT'});
 assert.equal((await setup.query('select count(*)::int n from public.recurrence_series where space_id=$1',[f.space])).rows[0].n,1);
 const next=await preview(setup,f,'C01',args);
 await setup.query('begin isolation level serializable');await auth(setup,f.user);
 await assert.rejects(setup.query(invocation('C01',args,next)),{code:'0A000',message:'S4_TRANSACTION_UNSUPPORTED'});await setup.query('rollback');
 }finally{for(const db of [setup,a,b]){await db.query('rollback');await db.end();}}
});
