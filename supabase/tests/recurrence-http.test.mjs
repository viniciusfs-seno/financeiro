import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';
import {connect} from '../../scripts/local-db.mjs';

test('M1 HTTP: vinte endpoints, JWT A/B/anon, COMMIT, replay integral e contratos fechados',async t=>{
 const auth=await readLocalAuth();const technical=await connect();
 try{
 const request=async(name,token,body)=>{
  const response=await fetch(auth.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:auth.publicKey,Authorization:`Bearer ${token??auth.publicKey}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const data=await response.json();return {status:response.status,data};
 };
 async function session(){const u=await createLocalTestUser(auth);const r=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:u.email,password:u.password}),signal:AbortSignal.timeout(15000)});assert.equal(r.status,200);return (await r.json()).access_token;}
 const a=await session(),b=await session();
 async function ok(name,body,token=a){const r=await request(name,token,body);assert.equal(r.status,200,`${name}: HTTP ${r.status}, code ${r.data?.code??'none'}`);return r.data;}
 const onboard=token=>ok('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'M1 HTTP fictício',p_timezone:'UTC',p_account_name:'Conta fictícia',p_opening_amount_minor:'0',p_opening_on:'2020-01-01'},token);
 const f=await onboard(a);await onboard(b);
 const terms={name:'Contrato HTTP fictício',direction:'expense',nature:'recurring_bill',payment:{medium:'bank',account_id:f.first_asset_account_id,card_id:null},category_id:null,forecast:{mode:'fixed',amount_minor:'10000'}};
 const schedule={frequency:'monthly',anchor_on:'2030-01-31',starts_on:'2030-02-10',ends_before:null};
 let series,segment,key;
 async function operate(c,name,args){
  const list=await ok('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100});
  const s=list.items.find(s=>s.id===(args.p_series_id??args.p_key?.series_id));
  const occurrence=args.p_key?await ok('get_personal_recurrence_occurrence',{p_key:args.p_key,p_cutoff:null}):null;
  const expected={space_revision:list.space_revision,series_revision:s?.revision??null,occurrence_revision:occurrence?.revisions.occurrence??null};
  const review=await ok('preview_personal_recurrence_command',{p_command:c,p_arguments:args,p_expected:expected});
  const body={p_request_id:randomUUID(),p_expected:expected,p_review:review,...args};
  // Public endpoint authorization is checked before foreign IDs/revisions leak.
  for(const token of [b,null,'invalid-jwt']){const denied=await request(name,token,body);assert.notEqual(denied.status,200);assert.equal(denied.data?.changes,undefined);}
  let receipt;
  await t.test(`${c} HTTP: efeito único, replay igual/divergente, revisão antiga`,async()=>{
   const countTables=['public.recurrence_space_heads','public.recurrence_series','public.recurrence_versions','public.recurrence_segments','public.recurrence_version_ranges','public.recurrence_occurrences','public.recurrence_events','public.recurrence_origins','public.recurrence_allocations','public.recurrence_allocation_releases','public.recurrence_refund_proofs','public.recurrence_operation_receipts','private.recurrence_operation_manifests','public.journal_entries','public.journal_lines','public.card_operations','public.import_batches'];
   const counts=async()=>(await technical.query('select jsonb_build_object('+countTables.map(table=>`'${table}',(select count(*)::int from ${table} where space_id=$1)`).join(',')+') r',[f.space_id])).rows[0].r;
   const beforeCounts=await counts();
   const bad=await request(name,a,{...body,p_expected:{...expected,space_revision:0}});assert.equal(bad.data.code,'22023');
   // Test-only fault AFTER real semantic/physical deferred guards. Never an RPC
   // or production toggle: installed by the local technical connection only.
   const before=await ok('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100});
   await technical.query(`create or replace function private.test_fail_m1_commit() returns trigger language plpgsql set search_path='' as $$begin
    if new.request_id='${body.p_request_id}'::uuid then raise exception 'TEST_COMMIT_REFUSED' using errcode='23514';end if;return null;end$$;
    revoke all on function private.test_fail_m1_commit() from public,anon,authenticated,service_role;
    create constraint trigger test_m1_commit_failure after insert on private.recurrence_operation_manifests deferrable initially deferred for each row execute function private.test_fail_m1_commit()`);
   try{const failed=await request(name,a,body);assert.equal(failed.data.code,'23514');assert.equal(failed.data.message,'TEST_COMMIT_REFUSED');}
   finally{await technical.query('drop trigger test_m1_commit_failure on private.recurrence_operation_manifests;drop function private.test_fail_m1_commit()');}
   assert.deepEqual(await ok('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100}),before);
   assert.deepEqual(await counts(),beforeCounts);
   assert.equal((await request('get_personal_recurrence_receipt',a,{p_request_id:body.p_request_id})).data.code,'22023');
   receipt=await ok(name,body);assert.equal(receipt.command,c);assert.equal(receipt.replayed,false);
   const afterCounts=await counts();for(const table of ['public.journal_entries','public.journal_lines','public.card_operations','public.import_batches'])assert.equal(afterCounts[table],beforeCounts[table]);
   // Deliberately discard the first result as a caller with a lost response:
   // recovery sends the COMPLETE original UUID/payload, never a new UUID.
   assert.deepEqual(await ok(name,body),{...receipt,replayed:true});
   const diverged={...args,...(c==='C01'?{p_terms:{...args.p_terms,name:'Payload divergente'}}:{p_reason:'Payload divergente'})};
   const conflict=await request(name,a,{...body,...diverged,p_review:{...review,arguments:{...review.arguments,...diverged}}});
   assert.equal(conflict.data.code,'23505');assert.equal(conflict.data.message,'S4_IDEMPOTENCY_CONFLICT');
   const stale=await request(name,a,{...body,p_request_id:randomUUID()});assert.equal(stale.data.code,'55000');assert.equal(stale.data.message,'S4_REVIEW_CONFLICT');
   assert.deepEqual(await ok('get_personal_recurrence_receipt',{p_request_id:body.p_request_id}),receipt);
  });return receipt;
 }
 const made=await operate('C01','create_personal_recurrence',{p_terms:terms,p_schedule:schedule});series=made.changes.series_id;segment=made.result.segment_id;key={series_id:series,segment_id:segment,ordinal:'0'};
 await operate('C02','revise_personal_recurrence',{p_series_id:series,p_segment_id:segment,p_from_ordinal:'1',p_terms:{...terms,nature:'subscription'},p_reason:'Classificação prospectiva'});
 const replaced=await operate('C03','replace_personal_recurrence_schedule',{p_series_id:series,p_segment_id:segment,p_cutoff_on:'2031-01-01',p_schedule:{...schedule,anchor_on:'2031-01-10',starts_on:'2031-01-01'},p_terms:{...terms,nature:'subscription'},p_reason:'Nova cadência'});
 await operate('C04','set_personal_recurrence_lifecycle',{p_series_id:series,p_segment_id:replaced.result.segment_id,p_action:'pause',p_from_ordinal:'1',p_until_ordinal:'3',p_reason:'Pausa prospectiva'});
 await operate('C05','reschedule_personal_recurrence_occurrence',{p_key:key,p_adjusted_on:'2030-03-02',p_reason:'Reagendamento individual'});
 await operate('C14','revise_personal_recurrence_occurrence_terms',{p_key:key,p_override:{name:'Exceção individual'},p_intent:null,p_reason:'Nome individual'});
 await operate('C06','set_personal_recurrence_due',{p_key:key,p_mode:'confirm',p_due_minor:'10000',p_reason:'Devido confirmado'});
 const fact=await ok('post_personal_movement',{p_request_id:randomUUID(),p_kind:'expense',p_account_id:f.first_asset_account_id,p_destination_account_id:null,p_amount_minor:'4000',p_effective_on:'2020-01-02',p_description:'Despesa fictícia',p_category_id:null});
 const allocation=(entry,amount)=>({origin:{kind:'bank',entry_id:entry,account_id:f.first_asset_account_id},amount_minor:amount,expected_origin_revision:'0',replaces_allocation_id:null});
 const allocated=await operate('C10','allocate_personal_recurrence_evidence',{p_key:key,p_allocations:[allocation(fact.entry_id,'4000')],p_due_confirmation:null,p_override:{},p_accept_excess:false,p_reason:'Vínculo revisado'});
 await operate('C08','rebate_personal_recurrence_due',{p_key:key,p_due_minor:'4000',p_reason:'Abatimento real',p_supplier_reduction_confirmed:true});
 const corrected=await ok('correct_personal_movement',{p_request_id:randomUUID(),p_entry_id:fact.entry_id,p_reason:'Correção explícita',p_replacement:{version:1,kind:'expense',account_id:f.first_asset_account_id,destination_account_id:null,amount_minor:'3000',effective_on:'2020-01-02',description:'Substituto fictício',category_id:null}});
 const rebound=await operate('C12','rebind_personal_recurrence_evidence',{p_key:key,p_previous_allocation_id:allocated.changes.allocation_ids[0],p_replacement:allocation(corrected.replacement_entry_id,'3000'),p_override:{},p_reason:'Descendente escolhido'});
 await operate('C11','release_personal_recurrence_evidence',{p_key:key,p_allocation_ids:rebound.changes.allocation_ids,p_reason:'Liberação revisada'});
 await operate('C07','waive_personal_recurrence_occurrence',{p_key:key,p_reason:'Isenção integral real',p_supplier_waiver_confirmed:true});
 await operate('C09','reopen_personal_recurrence_occurrence',{p_key:key,p_due:{mode:'unknown',amount_minor:null},p_reason:'Cobrança voltou sem valor conhecido'});
 const card=await ok('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:null,p_expected_revision:'0',p_action:'create',p_data:{name:'Cartão fictício',closing_day:10,due_day:17}});
 const cardCall=(revision,action,data)=>ok('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card.card_id,p_expected_revision:String(revision),p_action:action,p_data:data});
 const buy=await cardCall(1,'purchase',{amount_minor:'10000',effective_on:'2020-01-02'});
 const cardSeries=await operate('C01','create_personal_recurrence',{p_terms:{...terms,payment:{medium:'card',account_id:null,card_id:card.card_id}},p_schedule:schedule});
 const cardKey={series_id:cardSeries.changes.series_id,segment_id:cardSeries.result.segment_id,ordinal:'0'};
 const cardAlloc=await operate('C10','allocate_personal_recurrence_evidence',{p_key:cardKey,p_allocations:[{origin:{kind:'card_purchase',transaction_id:buy.transaction_id},amount_minor:'10000',expected_origin_revision:'0',replaces_allocation_id:null}],p_due_confirmation:null,p_override:{},p_accept_excess:false,p_reason:'Compra revisada'});
 const refund=await cardCall(2,'refund',{amount_minor:'10000',effective_on:'2020-01-02',description:'Devolução real',purchase_root_id:buy.transaction_id});
 await operate('C13','close_personal_recurrence_by_refund',{p_key:cardKey,p_proofs:[{allocation_id:cardAlloc.changes.allocation_ids[0],refund_transaction_ids:[refund.transaction_id]}],p_obligation_closed_confirmed:true,p_reason:'Obrigação comprovadamente encerrada'});
 await t.test('Q01-Q06 HTTP: sem mutação, isolamento, limites e ausência de recibo alheio',async()=>{
  const calls=[['preview_personal_recurrence_command',{p_command:'C14',p_arguments:{p_key:key,p_override:{},p_intent:null,p_reason:'Prévia sem escrita'},p_expected:{space_revision:'0',series_revision:'0',occurrence_revision:'0'}}],
   ['get_personal_recurrence_series',{p_series_id:series,p_cursor:null,p_page_size:1}],
   ['get_personal_recurrence_calendar',{p_range:{from:'2030-01-01',to:'2031-01-01'},p_cutoff:null,p_filters:{series_ids:[series]},p_cursor:null,p_page_size:1}],
   ['get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null}],['get_personal_recurrence_history',{p_series_id:series,p_key:null,p_cursor:null,p_page_size:1}],
   ['get_personal_recurrence_receipt',{p_request_id:made.request_id}]];
  const before=await ok('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100});
  for(const [name,body] of calls){
   if(name!=='preview_personal_recurrence_command')await ok(name,body);
   for(const token of [b,null,'invalid-jwt'])assert.notEqual((await request(name,token,body)).status,200);
  }
  const bad=await request('get_personal_recurrence_calendar',a,{...calls[2][1],p_range:{from:'2030-01-01',to:'2031-01-02'}});assert.equal(bad.data.code,'22023');
  const invalid=await request('preview_personal_recurrence_command',a,{p_command:'C14',p_arguments:{p_key:key,p_override:{direction:'income'},p_intent:null,p_reason:'Recusa'},p_expected:{space_revision:'0',series_revision:'0',occurrence_revision:'0'}});assert.equal(invalid.data.code,'22023');
  assert.deepEqual(await ok('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100}),before);
 });
 }finally{
  await technical.query('drop trigger if exists test_m1_commit_failure on private.recurrence_operation_manifests;drop function if exists private.test_fail_m1_commit()');await technical.end();
 }
});
