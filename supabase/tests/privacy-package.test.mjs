import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,bank,create} from './helpers/recurrence.mjs';
import {createHash} from 'node:crypto';
import {buildExportPackage,verifyExportPackage} from '../../packages/domain/src/privacy-export.ts';

async function actor(db){
 const f=await fixture(db);f.session=randomUUID();
 await db.query("update auth.users set email=$2,email_confirmed_at=now() where id=$1",[f.user,`m5-${randomUUID()}@example.invalid`]);
 await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[f.session,f.user]);
 return f;
}
async function as(db,f,fn,age=0){
 await db.query('begin');try{
  await db.query('set local role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
   [f.user,JSON.stringify({sub:f.user,session_id:f.session,amr:[{method:'password',timestamp:Math.floor(Date.now()/1000)-age}]})]);
  const result=await fn();await db.query('commit');return result;
 }catch(e){await db.query('rollback');throw e;}
}
async function scenario(fn){const db=await connect();try{await fn(db,await actor(db));}finally{await db.end();}}
const request=(db,f,id=randomUUID(),kind='export',scope=f.space)=>as(db,f,async()=>(await db.query('select public.request_personal_privacy_package($1,$2,$3) r',[id,kind,scope])).rows[0].r);
const download=(db,f,id)=>as(db,f,async()=>(await db.query('select public.get_personal_privacy_package($1) r',[id])).rows[0].r);
test('M5 populated recurrence history exports JSON documents without monetary Number coercion',()=>scenario(async(db,f)=>{
 await create(db,f);const r=await request(db,f),body=(await download(db,f,r.request_id)).package;
 const hash=async s=>createHash('sha256').update(s).digest('hex');
 const packaged=await buildExportPackage(body,f.user,hash);await verifyExportPackage(packaged,hash);
 assert.equal(packaged.manifest.complete,true);
 assert.equal(body.version,2);assert.equal(body.json_document_encoding,'postgres-json-text');
 const manifest=body.datasets['private.recurrence_operation_manifests'][0];
 const jsonColumn=Object.keys(body.dataset_schema['private.recurrence_operation_manifests']).find(k=>body.dataset_schema['private.recurrence_operation_manifests'][k].encoding==='json-document-string');
 assert(jsonColumn);assert.equal(typeof manifest[jsonColumn],'string');
}));
test('M5 opaque JSON encoding retains exact numeric tokens but rejects nested credential fields',()=>scenario(async db=>{
 const text='{"amount_minor":9007199254740993,"nothing":null}';
 assert.equal((await db.query('select private.m5_safe_json_text($1) r',[text])).rows[0].r,text);
 for(const text of ['{"nested":[{"access_token":"FICTICIO"}]}','[{"deep":{"refresh_token":"FICTICIO"}}]'])
  await assert.rejects(db.query('select private.m5_safe_json_text($1)',[text]),{code:'55000',message:'EXPORT_FORBIDDEN_FIELD'});
}));
test('M5 legacy snapshot is preserved and cannot be silently recaptured under the same UUID',()=>scenario(async(db,f)=>{
 const old=await request(db,f);
 await db.query("update private.m5_privacy_requests set snapshot_body=jsonb_set(snapshot_body,'{version}','1') where actor_id=$1 and request_id=$2",[f.user,old.request_id]);
 const before=(await db.query('select snapshot_body from private.m5_privacy_requests where actor_id=$1 and request_id=$2',[f.user,old.request_id])).rows[0].snapshot_body;
 await assert.rejects(download(db,f,old.request_id),{code:'55000',message:'PRIVACY_PACKAGE_LEGACY_FORMAT'});
 assert.equal((await request(db,f,old.request_id)).replayed,true);
 assert.deepEqual((await db.query('select snapshot_body from private.m5_privacy_requests where actor_id=$1 and request_id=$2',[f.user,old.request_id])).rows[0].snapshot_body,before);
 assert.equal((await download(db,f,(await request(db,f)).request_id)).package.version,2);
}));

test('M5 export: complete classified snapshot, exact bigint, own-only identity, no financial writes',()=>scenario(async(db,a)=>{
 const b=await actor(db);await bank(db,a,'10000');await bank(db,b,'4321');
 const before=(await db.query('select count(*)::int n from public.journal_entries')).rows[0].n;
 const r=await request(db,a);const body=(await download(db,a,r.request_id)).package;
 assert.equal(body.complete,true);assert.equal(body.identity.id,a.user);assert.equal(body.currency,'BRL');
 assert.equal(Object.keys(body.datasets).length,60);assert.equal(body.exclusions.length,12);
 assert(!('private.integration_secrets' in body.datasets));assert(body.exclusions.some(entry=>entry.dataset==='private.integration_secrets'));
 assert(!('private.integration_usage' in body.datasets));assert(body.exclusions.some(entry=>entry.dataset==='private.integration_usage'));
 assert('private.integration_clients' in body.datasets);assert('private.integration_movements' in body.datasets);assert('private.category_events' in body.datasets);
 assert(!('private.m5_initial_passwords' in body.datasets));
 assert(body.exclusions.some(entry=>entry.dataset==='private.m5_initial_passwords'));
 assert(body.datasets['public.journal_lines'].some(l=>l.amount_minor==='10000'));
 assert(body.datasets['public.journal_lines'].every(l=>typeof l.amount_minor==='string'));
 assert(!JSON.stringify(body).includes(b.user));assert(!('encrypted_password' in body.identity));
 assert.equal((await db.query('select count(*)::int n from public.journal_entries')).rows[0].n,before);
}));
test('M5 snapshot remains historical after later writes; exact replay returns same protocol',()=>scenario(async(db,f)=>{
 const id=randomUUID();await request(db,f,id);const old=await download(db,f,id);await bank(db,f);
 const replay=await request(db,f,id);assert.equal(replay.replayed,true);assert.deepEqual(await download(db,f,id),old);
 await assert.rejects(request(db,f,id,'erasure_simulation'),{code:'PT409'});
}));
test('M5 A/B/anonymous and other-space export/download are denied; private DML never granted',()=>scenario(async(db,a)=>{
 const b=await actor(db),r=await request(db,a);
 await assert.rejects(download(db,b,r.request_id),{code:'42501'});
 await assert.rejects(request(db,b,randomUUID(),'export',a.space),{code:'42501'});
 await db.query('begin');try{await db.query('set local role anon');await assert.rejects(db.query('select public.get_personal_privacy_package($1)',[r.request_id]),{code:'42501'});}finally{await db.query('rollback');}
 for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("select has_table_privilege($1,'private.m5_privacy_requests','SELECT,INSERT,UPDATE,DELETE') allowed",[role])).rows[0].allowed,false);
}));
test('M5 stale AMR, unverified identity, and revoked session deny sensitive access',()=>scenario(async(db,f)=>{
 const r=await request(db,f);
 await assert.rejects(as(db,f,()=>db.query('select public.get_personal_privacy_package($1)',[r.request_id]),301),{code:'42501'});
 await db.query('update auth.users set email_confirmed_at=null where id=$1',[f.user]);
 await assert.rejects(download(db,f,r.request_id),{code:'42501'});
 await db.query('update auth.users set email_confirmed_at=now() where id=$1',[f.user]);
 await db.query('delete from auth.sessions where id=$1',[f.session]);
 await assert.rejects(download(db,f,r.request_id),{code:'42501'});
}));
test('M5 download expiry/revocation fail closed and do not reissue old payload',()=>scenario(async(db,f)=>{
 const r=await request(db,f);await as(db,f,()=>db.query('select public.revoke_personal_privacy_package($1)',[r.request_id]));
 await assert.rejects(download(db,f,r.request_id),{code:'42501'});assert.equal((await request(db,f,r.request_id)).replayed,true);
 const expired=await request(db,f);await db.query("update private.m5_privacy_requests set expires_at=now()-interval '1 second' where actor_id=$1 and request_id=$2",[f.user,expired.request_id]);
 await assert.rejects(download(db,f,expired.request_id),{code:'42501'});
}));
test('M5 erasure is an inventory simulation: no bypass, no erased ledger or identity',()=>scenario(async(db,f)=>{
 await bank(db,f);const before=(await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n;
 const r=await request(db,f,randomUUID(),'erasure_simulation');const body=(await download(db,f,r.request_id)).package;
 assert.equal(body.simulation_only,true);assert.equal(body.destructive_execution_enabled,false);assert.equal(body.dataset_counts['public.journal_entries'],before);
 assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,before);
 assert.equal((await db.query('select count(*)::int n from auth.users where id=$1',[f.user])).rows[0].n,1);
}));
test('M5 rollback: failed transaction does not leave protocol or financial mutation',()=>scenario(async(db,f)=>{
 const id=randomUUID();await assert.rejects(as(db,f,async()=>{await db.query('select public.request_personal_privacy_package($1,$2,$3)',[id,'export',f.space]);await db.query('select 1/0');}),{code:'22012'});
 assert.equal((await db.query('select count(*)::int n from private.m5_privacy_requests where actor_id=$1 and request_id=$2',[f.user,id])).rows[0].n,0);
}));
test('M5 unclassified schema and changed columns reject instead of claiming completeness',()=>scenario(async(db,f)=>{
 for(const sql of ['create table private.m5_unknown_test(id uuid)','alter table public.accounts add column m5_unknown_test text']){
  await db.query('begin');try{await db.query(sql);await db.query('savepoint unclassified');
   await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[f.user,JSON.stringify({sub:f.user,session_id:f.session,amr:[{method:'password',timestamp:Math.floor(Date.now()/1000)}]})]);
   await assert.rejects(db.query('select public.request_personal_privacy_package($1,$2,$3)',[randomUUID(),'export',f.space]),{code:'55000'});
  }finally{await db.query('rollback');}
 }
}));

test('M5 one snapshot spans a real concurrent financial COMMIT without mixing revisions',()=>scenario(async(db,f)=>{
 const waiting=await connect(),observer=await connect();
 try{
  const initial=(await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n;
  await db.query('begin');await db.query('lock table public.accounts in access exclusive mode');
  await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[f.user]);
  await db.query("select public.post_personal_movement($1,'expense',$2,null,'100','2020-01-02','Fato fictício',null)",[randomUUID(),f.account]);
  const pid=(await waiting.query('select pg_backend_pid() pid')).rows[0].pid;
  const pending=request(waiting,f);let blocked=false;
  const deadline=Date.now()+4000;
  while(Date.now()<deadline){
   blocked=(await observer.query("select wait_event_type='Lock' b from pg_stat_activity where pid=$1",[pid])).rows[0]?.b===true;
   if(blocked)break;await nextTurn();
  }
  assert.equal(blocked,true,'export must actually wait on the controlled source table lock');
  await db.query('commit');const r=await pending;
  const old=(await download(waiting,f,r.request_id)).package;
  assert.equal(old.datasets['public.journal_entries'].length,initial);
  const latest=(await download(waiting,f,(await request(waiting,f)).request_id)).package;
  assert.equal(latest.datasets['public.journal_entries'].length,initial+1);
 }finally{await db.query('rollback');await waiting.end();await observer.end();}
}));

test('M5 two identical concurrent requests produce one protocol and one immutable snapshot',()=>scenario(async(db,f)=>{
 const other=await connect(),observer=await connect(),id=randomUUID();
 try{
  await db.query('begin');await db.query("select pg_advisory_xact_lock(hashtextextended('m5:privacy:'||$1,0))",[f.user]);
  const pid=(await other.query('select pg_backend_pid() pid')).rows[0].pid;
  const first=request(other,f,id);let blocked=false;const deadline=Date.now()+4000;
  while(Date.now()<deadline){blocked=(await observer.query("select wait_event_type='Lock' b from pg_stat_activity where pid=$1",[pid])).rows[0]?.b===true;if(blocked)break;await nextTurn();}
  assert.equal(blocked,true);await db.query('commit');await first;
  const replay=await request(db,f,id);assert.equal(replay.replayed,true);
  assert.equal((await db.query('select count(*)::int n from private.m5_privacy_requests where actor_id=$1 and request_id=$2',[f.user,id])).rows[0].n,1);
 }finally{await db.query('rollback');await other.end();await observer.end();}
}));

test('M5 row budget refuses the entire package before claiming a truncated result is complete',()=>scenario(async(db,f)=>{
 const id=randomUUID();await db.query('begin');try{
  await db.query("insert into public.accounts(space_id,kind,name,currency) select $1,'asset','Limite fictício '||n,'BRL' from generate_series(1,10001) n",[f.space]);
  await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[f.user,JSON.stringify({sub:f.user,session_id:f.session,amr:[{method:'password',timestamp:Math.floor(Date.now()/1000)}]})]);
  await assert.rejects(db.query('select public.request_personal_privacy_package($1,$2,$3)',[id,'export',f.space]),{code:'54000'});
 }finally{await db.query('rollback');}
 assert.equal((await db.query('select count(*)::int n from private.m5_privacy_requests where actor_id=$1 and request_id=$2',[f.user,id])).rows[0].n,0);
}));
