import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {evaluateRecurrenceAttendance} from '../../packages/domain/src/recurrence-attendance.ts';
import {connect} from '../../scripts/local-db.mjs';
import {auth,tx,fixture,terms,preview,execute,invocation,command,view,allocateArgs} from './helpers/recurrence.mjs';

const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const s4Tables=['public.recurrence_space_heads','public.recurrence_series','public.recurrence_versions','public.recurrence_segments',
 'public.recurrence_version_ranges','public.recurrence_occurrences','public.recurrence_events','public.recurrence_origins',
 'public.recurrence_allocations','public.recurrence_allocation_releases','public.recurrence_refund_proofs',
 'public.recurrence_operation_receipts','private.recurrence_operation_manifests'];
async function snapshots(db,f,tables){const values=[];for(const table of tables)values.push((await db.query(`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]') v from ${table} t where space_id=$1`,[f.space])).rows[0].v);return digest(values);}
const financial=(db,f)=>snapshots(db,f,['public.journal_entries','public.journal_lines','public.card_transactions','public.card_operations']);
const proofRows=async(db,f)=>(await db.query('select allocation_id,refund_transaction_id,closure_event_id from public.recurrence_refund_proofs where space_id=$1 order by allocation_id,refund_transaction_id',[f.space])).rows;

async function setup(db,split=false){
 const f=await fixture(db);let revision=0;const cc=(action,data)=>tx(db,f.user,async()=>(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),f.card??null,String(revision++),action,data])).rows[0].r);
 const card=await cc('create',{name:'Cartão prova fictícia',closing_day:10,due_day:17});f.card=card.card_id;
 const buys=[];for(const amount of ['2000','3000'])buys.push(await cc('purchase',{amount_minor:amount,effective_on:'2020-01-02',description:'Compra legítima fictícia'}));
 const initial={p_terms:{...terms(f),payment:{medium:'card',account_id:null,card_id:f.card}},p_schedule:{frequency:'monthly',anchor_on:'2030-01-31',starts_on:'2030-01-01',ends_before:null}};
 const made=await command(db,f,'C01',initial),key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const adds=buys.map((b,i)=>({origin:{kind:'card_purchase',transaction_id:b.transaction_id},amount_minor:i===0?'2000':'3000',expected_origin_revision:'0',replaces_allocation_id:null}));
 const allocated=await command(db,f,'C10',allocateArgs(key,adds));const refunds=[];
 for(const [i,b] of buys.entries()){const amounts=split&&i===0?['750','1250']:[i===0?'2000':'3000'];for(const amount of amounts)refunds.push({purchase:b.transaction_id,...await cc('refund',{amount_minor:amount,effective_on:'2020-01-02',purchase_root_id:b.transaction_id,description:'Devolução integral comprovada'})});}
 const v=await view(db,f,key);const proofs=v.evidence.map(e=>({allocation_id:e.allocation_id,refund_transaction_ids:e.source.refunds.map(r=>r.id)})).reverse();
 const args={p_key:key,p_proofs:proofs,p_obligation_closed_confirmed:true,p_reason:'Obrigação encerrada explicitamente, sem ambiguidade'};
 const p=await preview(db,f,'C13',args,key),request=randomUUID(),ledger=await financial(db,f);
 const closed=await execute(db,f,'C13',args,p,request);assert.equal(await financial(db,f),ledger);
 return{f,key,adds,allocated,refunds,cc,args,p,request,closed};
}

async function oracle(db,f,v){
 // Complete historical allocation/release/proof sets from independent tables,
 // not a proof list reconstructed from the current Q04 evidence subset.
 const key={spaceId:f.space,seriesId:v.key.series_id,segmentId:v.key.segment_id,ordinal:BigInt(v.key.ordinal)};
 const rows=(await db.query(`select a.id,a.amount_minor::text,o.card_transaction_id,
  exists(select 1 from public.recurrence_allocation_releases r where r.space_id=a.space_id and r.allocation_id=a.id) released
  from public.recurrence_allocations a join public.recurrence_origins o on o.space_id=a.space_id and o.id=a.origin_id
  where a.space_id=$1 and a.occurrence_id=$2`,[f.space,v.occurrence_id])).rows;
 const origins=[];for(const row of rows)if(!origins.some(o=>o.id===row.card_transaction_id)){
  const s=(await db.query("select private.s4a_origin_projection($1,jsonb_build_object('kind','card_purchase','transaction_id',$2::uuid)) s",[f.space,row.card_transaction_id])).rows[0].s;
  origins.push({id:s.canonical_id,spaceId:f.space,kind:'card_purchase',signedMinor:-BigInt(s.amount_minor),occurredOn:s.effective_on,effective:s.effective,invalidReason:null,predecessorIds:[],refunds:s.refunds.map(r=>({id:r.id,purchaseOriginId:s.canonical_id,amountMinor:BigInt(r.amount_minor),occurredOn:r.effective_on,effective:r.effective,kind:'refund'}))});
 }
 const proofs=(await db.query('select allocation_id,array_agg(refund_transaction_id order by refund_transaction_id) refunds from public.recurrence_refund_proofs where space_id=$1 and closure_event_id=$2 group by allocation_id',[f.space,v.closure.requested_event_id])).rows;
 const result=evaluateRecurrenceAttendance({key,direction:'expense',medium:'card',forecast:{mode:v.forecast.mode,amountMinor:v.forecast.amount_minor===null?null:BigInt(v.forecast.amount_minor)},dueMinor:v.due.amount_minor===null?null:BigInt(v.due.amount_minor),intent:v.intent,revisions:[],closureProofs:proofs.map(p=>({allocationId:p.allocation_id,refundIds:p.refunds,obligationClosedConfirmed:true,unambiguous:true}))},
  {financialDay:v.context.financial_day,cutoff:v.context.cutoff,origins,book:{allocations:rows.map(r=>({id:r.id,key,originId:r.card_transaction_id,amountMinor:BigInt(r.amount_minor)})),releases:rows.filter(r=>r.released).map(r=>({allocationId:r.id,reason:'Liberação explícita'}))}});
 assert.equal(v.attendance.state,result.status);assert.equal(v.attendance.needs_review,result.needsReview);
 assert.deepEqual(v.attendance.reasons,result.reasons);assert.equal(v.attendance.gross_effective_minor,result.effectiveMinor.toString());
 return result;
}

async function check(db,s,valid){
 const v=await view(db,s.f,s.key);assert.equal(v.closure.current_valid,valid,`Q04 state=${v.attendance.state}`);assert.equal(v.attendance.closure_valid,valid);
 assert.equal(v.attendance.state,valid?'closed_by_refund':'needs_review');assert.equal(v.attendance.needs_review,!valid);
 assert.equal(v.attendance.reasons.includes('CLOSURE_PROOF_INVALID'),!valid);
 const q=await tx(db,s.f.user,async()=>(await db.query('select public.get_personal_recurrence_calendar($1,null,$2,null,50) r',[{from:'2030-01-01',to:'2030-02-01'},{series_ids:[s.key.series_id]}])).rows[0].r);
 assert.equal(q.items.length,1);assert.equal(q.items[0].attendance.closure_valid,valid);assert.equal(q.items[0].attendance.state,v.attendance.state);assert.deepEqual(q.items[0].attendance.reasons,v.attendance.reasons);
 await oracle(db,s.f,v);return v;
}
async function release(db,s,ids){const before=await financial(db,s.f),proofs=digest(await proofRows(db,s.f));await command(db,s.f,'C11',{p_key:s.key,p_allocation_ids:ids,p_reason:'Liberação explícita, sem apagar o encerramento histórico'});assert.equal(await financial(db,s.f),before);assert.equal(digest(await proofRows(db,s.f)),proofs);}

for(const split of [false,true])test(`C13 conjunto A/F: encerramento íntegro com ${split?'múltiplos refunds por compra':'duas alocações e duas provas'}`,async()=>{
 const db=await connect();try{const s=await setup(db,split);assert.equal((await proofRows(db,s.f)).length,split?3:2);assert.equal(new Set((await proofRows(db,s.f)).map(p=>p.allocation_id)).size,2);await check(db,s,true);
 await assert.rejects(command(db,s.f,'C13',{...s.args,p_obligation_closed_confirmed:false}),{code:'55000',message:'S4_EVIDENCE_INVALID'});
 }finally{await db.end();}
});
test('C13 conjunto B/G/I: C11 parcial invalida Q03/Q04 e corresponde ao T1',async()=>{
 const db=await connect();try{const s=await setup(db);await check(db,s,true);await release(db,s,[s.allocated.changes.allocation_ids[0]]);await check(db,s,false);}finally{await db.end();}
});
test('C13 conjunto C: C11 total invalida conclusão sem excluir provas ou evento',async()=>{
 const db=await connect();try{const s=await setup(db);await release(db,s,s.allocated.changes.allocation_ids);await check(db,s,false);assert.equal((await db.query("select count(*)::int n from public.recurrence_events where space_id=$1 and id=$2 and event_type='refund_closed'",[s.f.space,s.closed.changes.closure_event_id])).rows[0].n,1);}finally{await db.end();}
});
test('C13 conjunto D: corrigir refund da compra liberada não ressuscita encerramento',async()=>{
 const db=await connect();try{const s=await setup(db),v=await view(db,s.f,s.key),a=v.evidence[0];await release(db,s,[a.allocation_id]);const r=s.refunds.find(r=>r.purchase===a.source.canonical_id);assert.ok(r);await s.cc('correct',{transaction_id:r.transaction_id,reason:'Refund era erro fictício',replacement:null});await check(db,s,false);}finally{await db.end();}
});
test('C13 conjunto E: mesma cardinalidade com novos IDs legítimos não equivale à prova histórica',async()=>{
 const db=await connect();try{const s=await setup(db);await release(db,s,s.allocated.changes.allocation_ids);const again=await command(db,s.f,'C10',allocateArgs(s.key,s.adds.map(a=>({...a,expected_origin_revision:'2'}))));assert.equal(again.changes.allocation_ids.length,2);assert.ok(again.changes.allocation_ids.every(id=>!s.allocated.changes.allocation_ids.includes(id)));await check(db,s,false);}finally{await db.end();}
});
test('C13 conjunto adicional: prova antiga não cobre uma nova alocação efetiva',async()=>{
 const db=await connect();try{const s=await setup(db);await release(db,s,s.allocated.changes.allocation_ids);const b=await s.cc('purchase',{amount_minor:'1000',effective_on:'2020-01-02',description:'Terceira compra fictícia'});await s.cc('refund',{amount_minor:'1000',effective_on:'2020-01-02',purchase_root_id:b.transaction_id,description:'Terceiro refund real'});await command(db,s.f,'C10',allocateArgs(s.key,[...s.adds.map(a=>({...a,expected_origin_revision:'2'})),{origin:{kind:'card_purchase',transaction_id:b.transaction_id},amount_minor:'1000',expected_origin_revision:'0',replaces_allocation_id:null}]));await check(db,s,false);}finally{await db.end();}
});
test('C13 novo evento explícito: prova do evento atual não é contaminada pelas provas antigas',async()=>{
 const db=await connect();try{const s=await setup(db);await release(db,s,[s.allocated.changes.allocation_ids[0]]);const v=await check(db,s,false),args={...s.args,p_proofs:v.evidence.map(e=>({allocation_id:e.allocation_id,refund_transaction_ids:e.source.refunds.map(r=>r.id)}))};const again=await command(db,s.f,'C13',args);assert.notEqual(again.changes.closure_event_id,s.closed.changes.closure_event_id);assert.equal((await proofRows(db,s.f)).length,3);await check(db,s,true);}finally{await db.end();}
});
test('C11/Q04 MVCC: leitura concorrente só muda do conjunto completo após COMMIT real',async()=>{
 const db=await connect(),reader=await connect();try{const s=await setup(db),args={p_key:s.key,p_allocation_ids:[s.allocated.changes.allocation_ids[0]],p_reason:'Liberação atômica observável'},p=await preview(db,s.f,'C11',args,s.key);await db.query('begin');await db.query("set local statement_timeout='8s'");await auth(db,s.f.user);await db.query(invocation('C11',args,p));await check(reader,s,true);await db.query('commit');await check(reader,s,false);}finally{await db.query('rollback');await db.end();await reader.end();}
});
test('C13 recibo/Q05: replay histórico não reativa conclusão invalidada nem muda provas',async()=>{
 const db=await connect();try{const s=await setup(db);await release(db,s,[s.allocated.changes.allocation_ids[0]]);const before=await snapshots(db,s.f,s4Tables);assert.deepEqual(await execute(db,s.f,'C13',s.args,s.p,s.request),{...s.closed,replayed:true});const receipt=await tx(db,s.f.user,async()=>(await db.query('select public.get_personal_recurrence_receipt($1) r',[s.request])).rows[0].r);assert.equal(receipt.request_id,s.request);const history=await tx(db,s.f.user,async()=>(await db.query('select public.get_personal_recurrence_history($1,null,null,100) r',[s.key.series_id])).rows[0].r);assert.equal(history.items.filter(e=>e.event_type==='refund_closed').length,1);assert.equal(history.items.filter(e=>e.event_type==='evidence_released').length,1);assert.equal(await snapshots(db,s.f,s4Tables),before);await check(db,s,false);}finally{await db.end();}
});
test('C13 segurança H: A/B/anônimo, ACL privada e provas imutáveis',async()=>{
 const db=await connect();try{const s=await setup(db),other=await fixture(db),before=await snapshots(db,s.f,s4Tables);await assert.rejects(view(db,other,s.key),{code:'22023',message:'S4_RESOURCE_NOT_AVAILABLE'});await assert.rejects(tx(db,other.user,()=>db.query('select public.get_personal_recurrence_receipt($1)',[s.request])),{code:'22023',message:'S4_RESOURCE_NOT_AVAILABLE'});await assert.rejects(tx(db,s.f.user,()=>db.query('select private.s4a_attendance($1,$2,current_date)',[s.f.space,{}])),{code:'42501'});await assert.rejects(tx(db,s.f.user,()=>db.query('delete from public.recurrence_refund_proofs where space_id=$1',[s.f.space])),{code:'42501'});
 await db.query('begin');await db.query('set local role anon');await assert.rejects(db.query('select public.get_personal_recurrence_occurrence($1,null)',[s.key]),{code:'42501'});await db.query('rollback');
 await assert.rejects(db.query('delete from public.recurrence_refund_proofs where space_id=$1',[s.f.space]),{code:'23514'});assert.equal(await snapshots(db,s.f,s4Tables),before);await check(db,s,true);
 }finally{await db.query('rollback');await db.end();}
});
test('C13 COMMIT H: C11 recusado pela guarda reverte as13 estruturas e mantém prova válida',async()=>{
 const db=await connect();try{const s=await setup(db),args={p_key:s.key,p_allocation_ids:[s.allocated.changes.allocation_ids[0]],p_reason:'Liberação sujeita a falha diferida'},p=await preview(db,s.f,'C11',args,s.key),before=await snapshots(db,s.f,s4Tables),ledger=await financial(db,s.f);
 // Owner-only fault injection in the disposable DB; no public API or grants.
 await db.query(`create function private.test_c13_poison_manifest() returns trigger language plpgsql set search_path='' as $$begin if new.actor_id='${s.f.user}'::uuid then new.financial_dependencies:=new.financial_dependencies-'operational_contract';end if;return new;end$$;
 revoke all on function private.test_c13_poison_manifest() from public,anon,authenticated,service_role;
 create trigger aaa_c13_test_manifest before insert on private.recurrence_operation_manifests for each row execute function private.test_c13_poison_manifest()`);
 await db.query('begin');await db.query("set local statement_timeout='8s'");await auth(db,s.f.user);const provisional=(await db.query(invocation('C11',args,p))).rows[0].r;assert.equal(provisional.command,'C11');await assert.rejects(db.query('commit'),{code:'23514',message:'S4_INTEGRITY_ERROR'});await db.query('rollback');assert.equal(await snapshots(db,s.f,s4Tables),before);assert.equal(await financial(db,s.f),ledger);await check(db,s,true);
 }finally{await db.query('rollback');await db.query('drop trigger if exists aaa_c13_test_manifest on private.recurrence_operation_manifests;drop function if exists private.test_c13_poison_manifest()');await db.end();}
});
