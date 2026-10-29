import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';

test('M1 HTTP: PostgREST não pode converter JSON number em Money/Natural textual antes da validação',async t=>{
 const local=await readLocalAuth();
 for(const kind of ['money','ordinal','confirmation','reason'])await t.test(kind,async()=>{
  const u=await createLocalTestUser(local);const login=await fetch(local.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:local.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:u.email,password:u.password}),signal:AbortSignal.timeout(15000)});assert.equal(login.status,200);const token=(await login.json()).access_token;
  const call=async(name,body)=>{const r=await fetch(local.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:local.publicKey,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});return {status:r.status,data:await r.json()};};
  const ok=async(name,body)=>{const r=await call(name,body);assert.equal(r.status,200,`${name}: ${r.data?.code??r.status}`);return r.data;};
  const f=await ok('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Tipos HTTP fictícios',p_timezone:'UTC',p_account_name:'Conta fictícia',p_opening_amount_minor:'0',p_opening_on:'2020-01-01'});
  const terms={name:'Série de prova',direction:'expense',nature:'recurring_bill',payment:{medium:'bank',account_id:f.first_asset_account_id,card_id:null},category_id:null,forecast:{mode:'fixed',amount_minor:'10000'}};
  const args={p_terms:terms,p_schedule:{frequency:'monthly',anchor_on:'2030-01-31',starts_on:'2030-02-10',ends_before:null}};const expected={space_revision:'0',series_revision:null,occurrence_revision:null};
  const review=await ok('preview_personal_recurrence_command',{p_command:'C01',p_arguments:args,p_expected:expected});const made=await ok('create_personal_recurrence',{p_request_id:randomUUID(),p_expected:expected,p_review:review,...args});
  const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
  const specific=kind==='money'?{p_key:key,p_mode:'confirm',p_due_minor:'4000',p_reason:'Valor textual explícito'}:kind==='ordinal'?
   {p_series_id:made.changes.series_id,p_segment_id:made.result.segment_id,p_from_ordinal:'1',p_terms:{...terms,nature:'subscription'},p_reason:'Ordinal textual explícito'}:
   {p_key:key,p_reason:kind==='reason'?'123':'Concessão explícita',p_supplier_waiver_confirmed:true};
  const c=kind==='money'?'C06':kind==='ordinal'?'C02':'C07',name=kind==='money'?'set_personal_recurrence_due':kind==='ordinal'?'revise_personal_recurrence':'waive_personal_recurrence_occurrence';const e={space_revision:'1',series_revision:'1',occurrence_revision:kind==='ordinal'?null:'0'};
  const reviewed=await ok('preview_personal_recurrence_command',{p_command:c,p_arguments:specific,p_expected:e});const body={p_request_id:randomUUID(),p_expected:e,p_review:reviewed,...specific};
  const bad=await call(name,{...body,...(kind==='money'?{p_due_minor:4000}:kind==='ordinal'?{p_from_ordinal:1}:kind==='confirmation'?{p_supplier_waiver_confirmed:1}:{p_reason:123})});
  assert.equal(bad.status,400,'A coerção de transporte não pode aceitar o tipo JSON errado');assert.equal(bad.data.code,'22023');
  assert.equal((await ok('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:10})).space_revision,'1');
  assert.equal((await ok(name,{...body,p_request_id:randomUUID()})).command,c);
 });
});
