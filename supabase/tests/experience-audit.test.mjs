import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,bank,tx,auth} from './helpers/recurrence.mjs';

const defaults={theme:'system',discreet:false,motion:'system',density:'comfortable',motivation:true,shortcuts:['central','movement','panorama','planning','calendar','recurrence','payable']};
const input=preferences=>({request_id:randomUUID(),expected_revision:'0',preferences});
const invoke=(db,p)=>db.query('select public.set_personal_experience_preferences($1::jsonb) r',[JSON.stringify(p)]);
test('M4 audit: populated financial base survives additive preference schema upgrade without read writes',async()=>{
 const db=await connect();try{
  const expected=readdirSync(new URL('../migrations/',import.meta.url)).filter(f=>f.endsWith('.sql')).map(f=>f.split('_')[0]).sort();
  const installed=(await db.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r=>r.version);assert.deepEqual(installed,expected);console.log('M4 installed migration inventory:',JSON.stringify({count:installed.length,latest:installed.at(-1)}));
  const f=await fixture(db);await bank(db,f);
  const before=(await tx(db,f.user,()=>db.query('select public.get_personal_account_snapshot() r'))).rows[0].r;
  const entries=(await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n;
  await db.query('begin');try{
   // Transactional reconstruction of the pre-M4 schema only. No old migration
   // or writer changes; rollback restores existing M4 fixtures after the proof.
   await db.query('drop function public.get_personal_experience_preferences(),public.set_personal_experience_preferences(jsonb);drop table private.user_experience_preference_receipts,private.user_experience_preferences;drop function private.m4_preferences(jsonb),private.m4_default_preferences()');
   assert.equal((await db.query("select to_regclass('private.user_experience_preferences') r")).rows[0].r,null);
   await db.query(readFileSync(new URL('../migrations/20261106230551_m4_user_experience_preferences.sql',import.meta.url),'utf8'));
   await auth(db,f.user);const read=(await db.query('select public.get_personal_experience_preferences() r')).rows[0].r;assert.equal(read.revision,'0');assert.deepEqual(read.preferences,{...defaults,motivation:false});
   assert.deepEqual((await db.query('select public.get_personal_account_snapshot() r')).rows[0].r,before);
   await db.query('reset role');assert.equal((await db.query('select count(*)::int n from private.user_experience_preferences')).rows[0].n,0);assert.equal((await db.query('select count(*)::int n from private.user_experience_preference_receipts')).rows[0].n,0);
   assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,entries);
  }finally{await db.query('rollback');}
 }finally{await db.end();}
});
test('M4 audit: nonexistent identity and excessive original JSON fail without profile or receipt',async()=>{
 const db=await connect();try{
  await assert.rejects(tx(db,randomUUID(),()=>db.query('select public.get_personal_experience_preferences()')),{code:'55000',detail:'CONTEXT_NOT_READY'});
  await assert.rejects(tx(db,randomUUID(),()=>invoke(db,input(defaults))),{code:'55000',detail:'CONTEXT_NOT_READY'});
  const f=await fixture(db);
  for(const prefs of [{...defaults,theme:'x'.repeat(100000)},{...defaults,shortcuts:Array(1000).fill('central')},{...defaults,extra:{deep:['x'.repeat(100000)]}}])await assert.rejects(tx(db,f.user,()=>invoke(db,input(prefs))),{code:'22023'});
  assert.equal((await db.query('select count(*)::int n from private.user_experience_preferences where user_id=$1',[f.user])).rows[0].n,0);assert.equal((await db.query('select count(*)::int n from private.user_experience_preference_receipts where user_id=$1',[f.user])).rows[0].n,0);
 }finally{await db.end();}
});
test('M4 audit: technical BYPASSRLS is distinct from authenticated self-only wrappers and closed schema ACL',async()=>{
 const db=await connect();try{
  const a=await fixture(db),b=await fixture(db);await tx(db,a.user,()=>invoke(db,input({...defaults,theme:'dark'})));
  const owner=(await db.query("select rolsuper,rolbypassrls from pg_roles where rolname='postgres'")).rows[0];assert.equal(owner.rolsuper,false);assert.equal(owner.rolbypassrls,true);
  assert.equal((await db.query('select count(*)::int n from private.user_experience_preferences where user_id=$1',[a.user])).rows[0].n,1);
  const own=(await tx(db,b.user,()=>db.query('select public.get_personal_experience_preferences() r'))).rows[0].r;assert.equal(own.user_id,b.user);assert.equal(own.preferences.theme,'system');
  for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("select has_table_privilege($1,'private.user_experience_preferences','SELECT,INSERT,UPDATE,DELETE') allowed",[role])).rows[0].allowed,false);
 }finally{await db.end();}
});
