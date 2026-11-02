import test from 'node:test';
import assert from 'node:assert/strict';
import {connect} from '../../scripts/local-db.mjs';
import {auth,fixture,terms,schedule,preview,invocation} from './helpers/recurrence.mjs';

for(const mode of ['marker','receipt'])test(`M1 AT-06 adversarial: plano fisicamente coerente com ${mode} adulterado falha no COMMIT`,async()=>{
 const db=await connect();try{const f=await fixture(db);const args={p_terms:terms(f),p_schedule:schedule};const p=await preview(db,f,'C01',args);
 // Local technical fault injection only. No client permission or RPC is added.
 const mutation=mode==='marker'?"new.financial_dependencies:=new.financial_dependencies-'operational_contract';":`new.expected_receipt:=jsonb_set(new.expected_receipt,'{changes,event_ids}','[]'::jsonb);
  select jsonb_agg(case when value->>'table'='recurrence_operation_receipts' then jsonb_set(value,'{after,result}',new.expected_receipt) else value end order by ordinality) into new.write_plan from jsonb_array_elements(new.write_plan) with ordinality;`;
 await db.query(`create function private.test_m1_poison_manifest() returns trigger language plpgsql set search_path='' as $$begin
  if new.actor_id='${f.user}'::uuid then ${mutation} end if;return new;end$$;
  revoke all on function private.test_m1_poison_manifest() from public,anon,authenticated,service_role;
  create trigger aaa_m1_test_manifest before insert on private.recurrence_operation_manifests for each row execute function private.test_m1_poison_manifest()`);
 if(mode==='receipt')await db.query(`create function private.test_m1_poison_receipt() returns trigger language plpgsql set search_path='' as $$begin
  if new.created_by='${f.user}'::uuid then select m.expected_receipt into new.result from private.recurrence_operation_manifests m where m.space_id=new.space_id and m.request_id=new.request_id;end if;return new;end$$;
  revoke all on function private.test_m1_poison_receipt() from public,anon,authenticated,service_role;
  create trigger aaa_m1_test_receipt before insert on public.recurrence_operation_receipts for each row execute function private.test_m1_poison_receipt()`);
 await db.query('begin');await db.query("set local statement_timeout='8s'");await auth(db,f.user);
 const provisional=(await db.query(invocation('C01',args,p))).rows[0].r;assert.equal(provisional.command,'C01');
 await assert.rejects(db.query('commit'),{code:'23514',message:'S4_INTEGRITY_ERROR'});await db.query('rollback');
 for(const table of ['public.recurrence_space_heads','public.recurrence_series','public.recurrence_versions','public.recurrence_segments','public.recurrence_version_ranges','public.recurrence_events','public.recurrence_operation_receipts','private.recurrence_operation_manifests'])assert.equal((await db.query(`select count(*)::int n from ${table} where space_id=$1`,[f.space])).rows[0].n,0);
 }finally{
  await db.query('rollback');await db.query('drop trigger if exists aaa_m1_test_receipt on public.recurrence_operation_receipts;drop trigger if exists aaa_m1_test_manifest on private.recurrence_operation_manifests;drop function if exists private.test_m1_poison_receipt();drop function if exists private.test_m1_poison_manifest()');await db.end();
 }
});
