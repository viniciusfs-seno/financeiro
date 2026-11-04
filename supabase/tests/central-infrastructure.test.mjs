import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,create,bank,command,allocateArgs,addition,tx} from './helpers/recurrence.mjs';
const tables=['payable_obligations','payable_allocations','payable_allocation_releases','payable_refund_proofs','central_events','central_operation_receipts','central_reminder_preferences','central_reminder_states','central_space_heads'];
test('Central physical foundation: nine public tables and two private, owner RLS and closed writes',async()=>{
 const db=await connect();try{
  const rows=(await db.query(`select n.nspname,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relname=any($1::text[])`,[[...tables,'central_operation_manifests','central_origin_claims']])).rows;
  assert.equal(rows.length,11);assert.ok(rows.every(r=>r.relrowsecurity));
  for(const name of tables){for(const role of ['anon','authenticated']){
   const acl=(await db.query("select has_table_privilege($1,$2,'INSERT') i,has_table_privilege($1,$2,'UPDATE') u,has_table_privilege($1,$2,'DELETE') d",[role,'public.'+name])).rows[0];assert.deepEqual(acl,{i:false,u:false,d:false});
  }}
  for(const role of ['anon','authenticated','service_role']){
   assert.equal((await db.query("select has_table_privilege($1,'private.central_origin_claims','SELECT') allowed",[role])).rows[0].allowed,false);
   assert.equal((await db.query("select count(*)::int n from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace where ns.nspname='private' and left(p.proname,8)='central_' and has_function_privilege($1,p.oid,'EXECUTE')",[role])).rows[0].n,0);
  }
  const policies=(await db.query("select tablename,qual,with_check from pg_policies where schemaname='private' and tablename=any($1) and policyname='client_deny'",[['central_operation_manifests','central_origin_claims']])).rows;assert.equal(policies.length,2);assert.ok(policies.every(p=>p.qual==='false'&&p.with_check==='false'));
 }finally{await db.end();}
});
test('Central index: backfill corresponds exactly to all current M1 origins',async()=>{
 const db=await connect();try{
  const differences=(await db.query(`with expected as(select space_id,kind,coalesce(bank_line_id,card_transaction_id) canonical_id,'recurrence'::text source_kind,current_allocation_id allocation_id from public.recurrence_origins where current_allocation_id is not null),actual as(select * from private.central_origin_claims where source_kind='recurrence') select count(*)::int n from ((select * from expected except select * from actual) union all (select * from actual except select * from expected)) q`)).rows[0].n;assert.equal(differences,0);
 }finally{await db.end();}
});
test('Central claim: M1 allocation/release maintains index; tampering fails at COMMIT and rolls back',async()=>{
 const db=await connect();try{
  const f=await fixture(db),series=await create(db,f),key={series_id:series.changes.series_id,segment_id:series.changes.segment_id,ordinal:'0'};
  // C01 receipt has K only after occurrence materialization; get the real segment.
  key.segment_id=(await db.query('select id from public.recurrence_segments where space_id=$1 and series_id=$2',[f.space,key.series_id])).rows[0].id;
  const fact=await bank(db,f);const receipt=await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)]));
  const claim=(await db.query('select * from private.central_origin_claims where space_id=$1',[f.space])).rows[0];assert.equal(claim.source_kind,'recurrence');assert.equal(claim.allocation_id,receipt.changes.allocation_ids[0]);
  await db.query('begin');await db.query('delete from private.central_origin_claims where space_id=$1',[f.space]);
  await assert.rejects(db.query('commit'),e=>e.code==='23514'&&e.message==='CENTRAL_CLAIM_INTEGRITY');await db.query('rollback');
  assert.equal((await db.query('select count(*)::int n from private.central_origin_claims where space_id=$1',[f.space])).rows[0].n,1);
  await command(db,f,'C11',{p_key:key,p_allocation_ids:[claim.allocation_id],p_reason:'Liberação explícita fictícia'});
  assert.equal((await db.query('select count(*)::int n from private.central_origin_claims where space_id=$1',[f.space])).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from public.recurrence_allocations where space_id=$1',[f.space])).rows[0].n,1);
 }finally{await db.end();}
});
test('Central manifest: even technical owner cannot insert a projection without a plan',async()=>{
 const db=await connect();try{const f=await fixture(db);
  await assert.rejects(tx(db,f.user,async()=>{await db.query('reset role');return db.query(`insert into public.payable_obligations values($1,$2,'{"direction":"expense"}','2026-11-10',null,'active',null,1,$3,$4,$5,statement_timestamp())`,[f.space,randomUUID(),randomUUID(),randomUUID(),f.user]);}),e=>e.code==='23514'&&e.message==='CENTRAL_MANIFEST_REQUIRED');
  assert.equal((await db.query('select count(*)::int n from public.payable_obligations where space_id=$1',[f.space])).rows[0].n,0);
 }finally{await db.end();}
});
