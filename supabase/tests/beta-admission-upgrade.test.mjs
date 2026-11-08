import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,bank} from './helpers/recurrence.mjs';
test('M5 populated C1 to admission upgrade preserves financial facts and rolls back the test reconstruction',async()=>{
 const db=await connect();try{
  const f=await fixture(db);await bank(db,f);
  const fingerprints=async()=>(await db.query("select md5(string_agg(to_jsonb(l)::text,chr(10) order by l.id)) hash from public.journal_lines l where space_id=$1",[f.space])).rows[0].hash;
  const before=await fingerprints();await db.query('begin');try{
   await db.query('drop function public.accept_local_beta_invitation(text),public.m5_request_gate(),private.m5_issue_invitation(text,text),private.m5_revoke_participant(uuid)');
   await db.query('drop table private.m5_participants,private.m5_invitations,private.m5_pilot_control');
   await db.query("delete from private.m5_export_catalog where schema_name='private' and table_name in ('m5_participants','m5_invitations','m5_pilot_control')");
   await db.query(readFileSync(new URL('../migrations/20261108132800_m5_local_admission.sql',import.meta.url),'utf8'));
   // Reconstruct the subsequent control-column upgrade without discarding its history.
   await db.query('alter table private.m5_pilot_control add column revision bigint not null default 1 check(revision>0)');
   await db.query("update private.m5_export_catalog set shape_hash=(select md5(string_agg(a.attname||':'||format_type(a.atttypid,a.atttypmod),',' order by a.attnum)) from pg_attribute a where a.attrelid='private.m5_pilot_control'::regclass and a.attnum>0 and not a.attisdropped) where schema_name='private' and table_name='m5_pilot_control'");
   assert.equal(await fingerprints(),before);
   assert.equal((await db.query('select enabled from private.m5_pilot_control')).rows[0].enabled,false);
   assert.equal((await db.query("select has_table_privilege('authenticated','private.m5_participants','SELECT,INSERT,UPDATE,DELETE') allowed")).rows[0].allowed,false);
  }finally{await db.query('rollback');}
  assert.equal(await fingerprints(),before);
 }finally{await db.end();}
});
