import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,bank} from './helpers/recurrence.mjs';
test('M5 populated 55 to 61 upgrade preserves financial facts and rolls back only its own reconstruction',async()=>{
 const db=await connect();try{
  const f=await fixture(db);await bank(db,f);
  const fingerprints=async()=>(await db.query("select md5(string_agg(to_jsonb(l)::text,chr(10) order by l.id)) hash from public.journal_lines l where space_id=$1",[f.space])).rows[0].hash;
  const before=await fingerprints();await db.query('begin');try{
   assert.equal((await db.query("select count(*)::int n from pg_tables where schemaname='private' and left(tablename,3)='m5_'")).rows[0].n,10,'reconstruct only the reviewed M5 footprint');
   // Only this unincorporated macrodelivery is reconstructed, under a rollback.
   // No historical financial trigger, writer or table is disabled/dropped.
   await db.query(`do $$declare r record;begin
    for r in select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) args from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where (n.nspname='private' and left(p.proname,3)='m5_') or (n.nspname in ('public','private') and p.proname like '%integration%') or (n.nspname='public' and p.proname in ('request_personal_privacy_package','get_personal_privacy_package','revoke_personal_privacy_package','accept_local_beta_invitation','m5_request_gate','complete_pilot_initial_password','manage_pilot_password_link','rename_personal_category','restore_personal_category','add_suggested_categories','find_similar_personal_movements')) or (n.nspname='private' and p.proname in ('category_suggestions','integration_category','integration_category_names'))
    loop execute format('drop function if exists %I.%I(%s) cascade',r.nspname,r.proname,r.args);end loop;
    for r in select tablename from pg_tables where schemaname='private' and (left(tablename,3)='m5_' or left(tablename,12)='integration_' or tablename='category_events')
    loop execute format('drop table if exists private.%I cascade',r.tablename);end loop;
    alter table public.categories drop column if exists icon;
   end$$;`);
   assert.equal((await db.query("select count(*)::int n from pg_tables where schemaname in ('public','private')")).rows[0].n,59);
   for(const name of ['20261108130830_m5_privacy_snapshot.sql','20261108132800_m5_local_admission.sql','20261108141943_m5_operational_controls.sql','20261109001455_m5_audit_admission_lock_order.sql','20261109001942_m5_audit_invitation_identity.sql','20261109005756_m5_audit_lossless_json_exports.sql'])
    await db.query(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
   assert.equal(await fingerprints(),before);
   assert.equal((await db.query('select enabled from private.m5_pilot_control')).rows[0].enabled,false);
   assert.equal((await db.query("select has_table_privilege('authenticated','private.m5_participants','SELECT,INSERT,UPDATE,DELETE') allowed")).rows[0].allowed,false);
   const snapshot=(await db.query('select private.m5_export_snapshot($1,$2) r',[f.user,f.space])).rows[0].r;
   assert.equal(snapshot.complete,true);assert(snapshot.datasets['public.journal_lines'].length>0);
   for(const name of ['20261202194500_s5_first_participant_invitation.sql','20261203100000_s5_two_hosted_participants.sql','20261203114500_s5_initial_password.sql','20261203121000_s5_initial_password_rls.sql','20261203235900_s5_pilot_password_link.sql','20261204021100_s5_password_link_without_provisional.sql','20261204101500_s5_direct_pilot_admission.sql','20261206180000_muse_integration_local.sql','20261206200000_muse_integration_rls.sql','20261206210000_muse_rate_limit.sql','20261206220000_category_suggestions_and_edits.sql','20261206221000_similar_movements.sql','20261206222000_muse_permissions.sql','20261206230000_habits_icons_menu.sql','20261207010000_motivation_default_on.sql'])
    await db.query(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
   const {rows:[control]}=await db.query('select enabled,hosted from private.m5_pilot_control');
   assert.deepEqual(control,{enabled:false,hosted:false});
   const upgraded=(await db.query('select private.m5_export_snapshot($1,$2) r',[f.user,f.space])).rows[0].r;
   assert.deepEqual(upgraded.datasets['public.journal_lines'],snapshot.datasets['public.journal_lines']);
   assert.equal(upgraded.complete,true);
   assert.equal(await fingerprints(),before);
  }finally{await db.query('rollback');}
  assert.equal(await fingerprints(),before);
 }finally{await db.end();}
});
