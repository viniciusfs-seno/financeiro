import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,auth} from './helpers/recurrence.mjs';

const defaults={theme:'system',discreet:false,motion:'system',density:'comfortable',motivation:false,shortcuts:['central','movement','panorama','planning','calendar','recurrence','payable']};
const input=(revision='0',prefs=defaults,id=randomUUID())=>({request_id:id,expected_revision:revision,preferences:globalThis.structuredClone(prefs)});
const invoke=(db,p)=>db.query('select public.set_personal_experience_preferences($1::jsonb) r',[JSON.stringify(p)]).then(r=>r.rows[0].r);
const read=(db,f)=>tx(db,f.user,async()=>(await db.query('select public.get_personal_experience_preferences() r')).rows[0].r);
const write=(db,f,p)=>tx(db,f.user,()=>invoke(db,p));
async function scenario(fn){const db=await connect();try{await fn(db,await fixture(db));}finally{await db.end();}}

test('M4 preferences catalog: two private RLS tables, closed ACL, exact public wrappers and safe owner/search_path',()=>scenario(async(db)=>{
 const tables=(await db.query("select c.relname,c.relrowsecurity,c.relowner::regrole::text owner,has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') client,has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') anon from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname in ('user_experience_preferences','user_experience_preference_receipts')")).rows;
 assert.equal(tables.length,2);assert(tables.every(r=>r.relrowsecurity&&!r.client&&!r.anon&&r.owner==='postgres'));
 const policies=(await db.query("select tablename,permissive,qual,with_check from pg_policies where schemaname='private' and tablename in ('user_experience_preferences','user_experience_preference_receipts')")).rows;
 assert.equal(policies.length,2);assert(policies.every(p=>p.permissive==='RESTRICTIVE'&&p.qual==='false'&&p.with_check==='false'));
 const functions=(await db.query("select p.proname,p.prosecdef,p.proconfig,has_function_privilege('authenticated',p.oid,'EXECUTE') client,has_function_privilege('anon',p.oid,'EXECUTE') anon from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('get_personal_experience_preferences','set_personal_experience_preferences')")).rows;
 assert.equal(functions.length,2);assert(functions.every(r=>r.prosecdef&&r.client&&!r.anon&&r.proconfig.includes('search_path=""')&&r.proconfig.includes('statement_timeout=8s')));
 assert.equal((await db.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname like 'm4_%' and (has_function_privilege('authenticated',p.oid,'EXECUTE') or has_function_privilege('anon',p.oid,'EXECUTE'))")).rows[0].n,0);
}));
test('M4 default read is pure: no preference row, receipt or synthetic financial entry',()=>scenario(async(db,f)=>{
 const before=(await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n;
 const a=await read(db,f),b=await read(db,f);assert.equal(a.revision,'0');assert.deepEqual(a.preferences,{...defaults,hidden_areas:[]});assert.deepEqual(a,b);
 assert.equal((await db.query('select count(*)::int n from private.user_experience_preferences where user_id=$1',[f.user])).rows[0].n,0);
 assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,before);
}));
test('M4 save commits non-financial preferences and exact old replay after another revision',()=>scenario(async(db,f)=>{
 const entries=(await db.query('select count(*)::int n from public.journal_entries')).rows[0].n;
 const p=input('0',{...defaults,theme:'dark',discreet:true,motion:'reduced',density:'compact',motivation:true,shortcuts:[...defaults.shortcuts].reverse()});
 const r=await write(db,f,p);assert.equal(r.revision,'1');assert.equal(r.request_id,p.request_id);assert.equal(r.replayed,false);assert.deepEqual(r.preferences,p.preferences);
 const next=await write(db,f,input('1'));assert.equal(next.revision,'2');
 const replay=await write(db,f,p);assert.deepEqual(replay,{...r,replayed:true});assert.equal((await read(db,f)).revision,'2');
 assert.equal((await db.query('select count(*)::int n from public.journal_entries')).rows[0].n,entries);
}));
test('M4 stale revision and divergent UUID reject without additional preference effects',()=>scenario(async(db,f)=>{
 const p=input();await write(db,f,p);
 await assert.rejects(write(db,f,input()),{code:'PT409',detail:'PREFERENCES_REVISION_CONFLICT'});
 await assert.rejects(write(db,f,{...p,preferences:{...defaults,theme:'dark'}}),{code:'PT409',detail:'PREFERENCES_REQUEST_CONFLICT'});
 assert.equal((await read(db,f)).revision,'1');assert.equal((await db.query('select count(*)::int n from private.user_experience_preference_receipts where user_id=$1',[f.user])).rows[0].n,1);
}));
test('M4 original JSON types, closed keys, exact shortcut set and canonical revision are enforced',()=>scenario(async(db,f)=>{
 const cases=[null,[],{},'invalid',{...input(),user_id:f.user},{...input(),request_id:1},{...input(),expected_revision:0},{...input(),expected_revision:'01'},{...input(),expected_revision:'9223372036854775807'},
  ...[{theme:['dark']},{theme:'other'},{discreet:'false'},{motivation:1},{motion:null},{density:{}},{extra:true},{shortcuts:defaults.shortcuts.slice(0,6)},{shortcuts:[...defaults.shortcuts.slice(0,6),'central']},{shortcuts:[...defaults.shortcuts.slice(0,6),'unapproved']},{shortcuts:[...defaults.shortcuts.slice(0,6),1]}].map(p=>input('0',{...defaults,...p}))];
 for(const p of cases)await assert.rejects(write(db,f,p),{code:'22023'});
 assert.equal((await read(db,f)).revision,'0');
}));
test('M4 A/B and anonymous: no cross-user parameter, private DML or internal function access',()=>scenario(async(db,a)=>{
 const b=await fixture(db),p=input('0',{...defaults,discreet:true});await write(db,a,p);
 assert.equal((await read(db,b)).revision,'0');assert.equal((await read(db,b)).preferences.discreet,false);
 const rb=await write(db,b,p);assert.equal(rb.user_id,b.user);assert.notEqual(rb.user_id,a.user);
 for(const f of [a,b])for(const sql of ['select * from private.user_experience_preferences','delete from private.user_experience_preference_receipts','select private.m4_default_preferences()'])await assert.rejects(tx(db,f.user,()=>db.query(sql)),{code:'42501'});
 await assert.rejects(tx(db,'',()=>db.query('select public.get_personal_experience_preferences()')),{code:'42501'});
 await db.query('begin');try{await db.query('set local role anon');await assert.rejects(db.query('select public.get_personal_experience_preferences()'),{code:'42501'});}finally{await db.query('rollback');}
}));
test('M4 transaction abort rolls back preference and receipt together',()=>scenario(async(db,f)=>{
 const p=input();await db.query('begin');try{await auth(db,f.user);await invoke(db,p);await assert.rejects(db.query('select 1/0'),{code:'22012'});}finally{await db.query('rollback');}
 assert.equal((await read(db,f)).revision,'0');assert.equal((await db.query('select count(*)::int n from private.user_experience_preference_receipts where user_id=$1',[f.user])).rows[0].n,0);
 const r=await write(db,f,p);assert.equal(r.replayed,false);
}));

async function blocked(pid){const observer=await connect();try{const until=Date.now()+4000;while(Date.now()<until){if((await observer.query("select wait_event_type='Lock' waiting from pg_stat_activity where pid=$1",[pid])).rows[0]?.waiting)return;await pause(10);}throw Error('Expected controlled preference lock wait');}finally{await observer.end();}}
for(const firstTheme of ['dark','light'])test(`M4 real concurrency: ${firstTheme} first, stale waiter rejected at COMMIT boundary`,()=>scenario(async(db,f)=>{
 const other=await connect();try{await db.query('begin');await auth(db,f.user);await invoke(db,input('0',{...defaults,theme:firstTheme}));
  await other.query('begin');await auth(other,f.user);const pid=(await other.query('select pg_backend_pid() pid')).rows[0].pid;
  const waiting=invoke(other,input('0',{...defaults,theme:firstTheme==='dark'?'light':'dark'})).then(()=>({ok:true}),error=>({error}));
  await blocked(pid);await db.query('commit');const outcome=await waiting;assert.equal(outcome.error?.detail,'PREFERENCES_REVISION_CONFLICT');await other.query('rollback');assert.equal((await read(db,f)).preferences.theme,firstTheme);
 }finally{await db.query('rollback');await other.query('rollback');await other.end();}
}));
test('M4 concurrent identical replay has one revision and one receipt',()=>scenario(async(db,f)=>{
 const other=await connect(),p=input();try{await db.query('begin');await auth(db,f.user);const first=await invoke(db,p);await other.query('begin');await auth(other,f.user);const pid=(await other.query('select pg_backend_pid() pid')).rows[0].pid;
  const waiting=invoke(other,p);await blocked(pid);await db.query('commit');const replay=await waiting;await other.query('commit');assert.deepEqual(replay,{...first,replayed:true});assert.equal((await read(db,f)).revision,'1');
 }finally{await db.query('rollback');await other.query('rollback');await other.end();}
}));
test('M4 an aborted holder releases the user lock and leaves no reservation or receipt',()=>scenario(async(db,f)=>{
 const other=await connect();try{await db.query('begin');await auth(db,f.user);await invoke(db,input());await other.query('begin');await auth(other,f.user);const pid=(await other.query('select pg_backend_pid() pid')).rows[0].pid;const waiting=invoke(other,input('0',{...defaults,theme:'dark'}));await blocked(pid);await db.query('rollback');const result=await waiting;await other.query('commit');assert.equal(result.revision,'1');assert.equal(result.replayed,false);assert.equal((await read(db,f)).preferences.theme,'dark');
 }finally{await db.query('rollback');await other.query('rollback');await other.end();}
}));
