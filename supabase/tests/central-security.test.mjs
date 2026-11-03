import test from 'node:test';
import assert from 'node:assert/strict';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx} from './helpers/recurrence.mjs';
import {centralCreate,json} from './helpers/central.mjs';
const methods=['preview_personal_central_command','mutate_personal_payable','set_personal_reminder_preferences','set_personal_reminder_state','get_personal_central_context','get_personal_payable','get_personal_central_reminder','get_personal_central_receipt','get_personal_payables','get_personal_central_history','get_personal_central_reminders','get_personal_central_origins'];
test('Central ACL: all twelve RPCs have exact authenticated grant, no PUBLIC/anon/service EXECUTE and empty search_path',async()=>{
 const db=await connect();try{const rows=(await db.query("select p.oid,p.proname,p.prosecdef,p.proconfig,r.rolname owner,r.rolbypassrls from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_roles r on r.oid=p.proowner where n.nspname='public' and p.proname=any($1)",[methods])).rows;assert.equal(rows.length,12);
  for(const r of rows){assert.equal(r.owner,'postgres');assert.equal(r.prosecdef,true);assert.ok(r.proconfig.includes('search_path=""'));
   assert.equal((await db.query("select count(*)::int n from aclexplode(coalesce((select proacl from pg_proc where oid=$1),acldefault('f',(select proowner from pg_proc where oid=$1)))) where grantee=0 and privilege_type='EXECUTE'",[r.oid])).rows[0].n,0);
   for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("select has_function_privilege($1,$2::oid,'EXECUTE') allowed",[role,r.oid])).rows[0].allowed,role==='authenticated');
  }
 }finally{await db.end();}
});
test('Central read APIs: A/B isolation, batched target failure, no hidden DML or preference materialization',async()=>{
 const db=await connect();try{const a=await fixture(db),b=await fixture(db),made=await centralCreate(db,a),target={kind:'payable',id:made.obligation_id};
  const snapshot=async()=>{const result=[];for(const table of ['public.central_space_heads','public.central_events','public.central_operation_receipts','public.central_reminder_preferences','public.central_reminder_states','private.central_operation_manifests'])result.push((await db.query(`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]') r from ${table} t where space_id=$1`,[a.space])).rows[0].r);return result;};const before=await snapshot();
  for(const q of [()=>db.query('select public.get_personal_central_reminder($1)',[target]),()=>db.query('select public.get_personal_central_reminders($1)',[json([target])]),()=>db.query('select public.get_personal_central_history($1)',[json(made.obligation_id)]),()=>db.query('select public.get_personal_central_receipt($1)',[json(made.request_id)])])await assert.rejects(tx(db,b.user,q),{code:'22023',message:'CENTRAL_RESOURCE_NOT_AVAILABLE'});
  await tx(db,a.user,async()=>{await db.query('select public.get_personal_central_context()');await db.query('select public.get_personal_payables()');await db.query('select public.get_personal_central_reminder($1)',[target]);await db.query('select public.get_personal_central_reminders($1)',[json([target])]);await db.query('select public.get_personal_central_history($1)',[json(made.obligation_id)]);await db.query('select public.get_personal_central_receipt($1)',[json(made.request_id)]);});assert.deepEqual(await snapshot(),before);
 }finally{await db.end();}
});
