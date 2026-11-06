// Explicit installation proof, intentionally outside the normal *.test.mjs glob.
// Requires the protected disposable database reset to the 36 incorporated
// migrations. This test never resets, drops data, accepts a URL or uses remote DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import {readdirSync} from 'node:fs';
import {connect} from '../../../scripts/local-db.mjs';
import {fixture,create,bank,addition,allocateArgs,command,preview,invocation,auth} from '../helpers/recurrence.mjs';
import {centralCreate,centralCommand} from '../helpers/central.mjs';

test('Central installation over occupied/released M1 origins serializes an in-flight M1 COMMIT before the backfill',async()=>{
 const db=await connect(),writer=await connect();let child,finished;
 try{
  assert.equal((await db.query('select count(*)::int n from supabase_migrations.schema_migrations')).rows[0].n,36,'Run only on the explicitly prepared local pre-Central database');
  assert.equal((await db.query("select to_regclass('private.central_origin_claims') absent")).rows[0].absent,null);
  const f=await fixture(db),s=await create(db,f),key={series_id:s.changes.series_id,segment_id:s.result.segment_id,ordinal:'0'};
  const occupied=await bank(db,f),released=await bank(db,f),inflight=await bank(db,f);
  const one=await command(db,f,'C10',allocateArgs(key,[addition(f,occupied.entry_id)]));
  const two=await command(db,f,'C10',allocateArgs(key,[addition(f,released.entry_id)]));
  await command(db,f,'C11',{p_key:key,p_allocation_ids:two.changes.allocation_ids,p_reason:'Liberação anterior à instalação'});
  const args=allocateArgs(key,[addition(f,inflight.entry_id)]),p=await preview(db,f,'C10',args,key);
  await writer.query('begin');await writer.query("set local statement_timeout='8s'");await auth(writer,f.user);
  const pending=(await writer.query(invocation('C10',args,p))).rows[0].r;
  child=spawn(process.execPath,['node_modules/supabase/dist/supabase.js','migration','up','--local','--yes'],{cwd:process.cwd(),env:{...process.env,SUPABASE_TELEMETRY_DISABLED:'1',DO_NOT_TRACK:'1'},stdio:['ignore','pipe','pipe']});
  let output='';child.stdout.on('data',b=>{output+=b;});child.stderr.on('data',b=>{output+=b;});
  finished=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>resolve({code,output}));});
  const deadline=performance.now()+6000;let waited=false;
  while(performance.now()<deadline){const rows=(await db.query("select 1 from pg_locks where relation='public.recurrence_origins'::regclass and not granted")).rows;if(rows.length){waited=true;break;}await pause(20);}
  assert.equal(waited,true,'Migration must encounter the actual in-flight M1 table lock');
  await writer.query('commit');
  const installed=await finished;assert.equal(installed.code,0,installed.output);
  const expectedVersions=readdirSync(new URL('../../migrations/',import.meta.url)).filter(n=>/^\d{14}_.+\.sql$/.test(n)).map(n=>n.slice(0,14)).sort();
  assert.deepEqual((await db.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r=>r.version),expectedVersions,'The populated upgrade must install every additive migration, including M3, without duplicates');
  const actual=(await db.query("select allocation_id from private.central_origin_claims where space_id=$1 and source_kind='recurrence' order by allocation_id",[f.space])).rows.map(r=>r.allocation_id);
  assert.deepEqual(actual,[one.changes.allocation_ids[0],pending.changes.allocation_ids[0]].sort(),'Committed preexisting and in-flight M1 evidence must both be occupied; released history must not be occupied');
  const payable=await centralCreate(db,f);
  for(const entry of [occupied.entry_id,inflight.entry_id])await assert.rejects(centralCommand(db,f,'allocate',payable.obligation_id,{allocations:[addition(f,entry,'1000','1')],accept_excess:false,reason:'Tentativa legítima em origem ocupada'}),{code:'55000',message:'CENTRAL_ORIGIN_OCCUPIED'});
  await centralCommand(db,f,'allocate',payable.obligation_id,{allocations:[addition(f,released.entry_id,'1000','2')],accept_excess:false,reason:'Origem explicitamente liberada antes da instalação'});
 }finally{await writer.query('rollback');if(finished)await finished;await writer.end();await db.end();}
});
