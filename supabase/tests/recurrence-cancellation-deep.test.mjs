import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {setTimeout as pause} from 'node:timers/promises';
import {connect} from '../../scripts/local-db.mjs';
import {auth,fixture,terms,schedule,preview,execute,command,view,invocation,bank,addition,allocateArgs,tx} from './helpers/recurrence.mjs';

const seedSignature='private.test_c04_seed(uuid,uuid,text,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb,uuid)';
before(async()=>{
 const db=await connect();try{
  // Local owner-only fixture: copy the REAL builder and control segment IDs only.
  // C04 under test always uses the unmodified production RPC/builder.
  let definition=(await db.query("select pg_get_functiondef('private.s4a_build(uuid,uuid,text,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb)'::regprocedure) d")).rows[0].d;
  assert.equal(definition.split('sgid:=gen_random_uuid()').length-1,2);
  assert.ok(definition.includes('ctx jsonb)'));
  definition=definition.replace('FUNCTION private.s4a_build(','FUNCTION private.test_c04_seed(')
   .replace('ctx jsonb)','ctx jsonb, p_fixture_segment uuid)').replaceAll('sgid:=gen_random_uuid()','sgid:=p_fixture_segment');
  await db.query('begin');await db.query(definition);
  await db.query(`revoke all on function ${seedSignature} from public,anon,authenticated,service_role`);await db.query('commit');
 }finally{await db.query('rollback');await db.end();}
});
after(async()=>{const db=await connect();try{await db.query(`drop function if exists ${seedSignature}`);}finally{await db.end();}});

const starts=['2030-02-10','2030-07-10','2031-01-10','2031-07-10'];
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const keyText=k=>`${k.series_id}/${k.segment_id}/${k.ordinal}`;
async function seed(db,f,c,args,id){
 const p=await preview(db,f,c,args),{proposal,...d}=p.review.dependencies,request=randomUUID();
 await db.query('begin');try{
  await db.query("set local statement_timeout='8s'");await auth(db,f.user);await db.query('reset role');
  await db.query("select pg_advisory_xact_lock(hashtextextended('financeiro:s4a:request:'||$1||':'||$2,0))",[f.space,request]);
  await db.query('select 1 from public.financial_spaces where id=$1 for share',[f.space]);
  await db.query('select private.s4a_lock_financial($1,$2)',[f.space,d]);
  await db.query("select pg_advisory_xact_lock(hashtextextended('financeiro:s4a:space:'||$1,0))",[f.space]);
  const receipt=(await db.query(`select private.test_c04_seed($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) r`,
   [f.space,request,c,args,p.expected,p.review,d,proposal,p.review.context,id])).rows[0].r;
  await db.query('commit');return receipt;
 }catch(e){await db.query('rollback');throw e;}
}
async function rows(db,f){return(await db.query('select to_jsonb(s) v from public.recurrence_segments s where space_id=$1 order by nominal_start,id',[f.space])).rows.map(x=>x.v);}
async function protectedRows(db,f){return(await db.query('select to_jsonb(o) v from public.recurrence_occurrences o where space_id=$1 order by id',[f.space])).rows.map(x=>digest(x.v));}
async function setup(db,count=3,order='desc'){
 const f=await fixture(db);
 const ranks=order==='asc'?[1,2,3,4]:order==='desc'?[4,3,2,1]:[3,1,4,2];
 const ids=ranks.slice(0,count).map(i=>`${String(i).padStart(8,'0')}-0000-4000-8000-000000000001`);
 const first=await seed(db,f,'C01',{p_terms:terms(f),p_schedule:schedule},ids[0]),series=first.changes.series_id;
 for(let i=1;i<count;i++)await seed(db,f,'C03',{p_series_id:series,p_segment_id:ids[i-1],p_cutoff_on:starts[i],
  p_schedule:{frequency:'monthly',anchor_on:starts[i],starts_on:starts[i],ends_before:null},p_terms:terms(f),p_reason:'Segmento cronológico fictício'},ids[i]);
 const keys=[{series_id:series,segment_id:ids[0],ordinal:'0'},{series_id:series,segment_id:ids.at(-1),ordinal:'3'}];
 for(const key of keys)await command(db,f,'C14',{p_key:key,p_override:{name:'Protegida determinística'},p_intent:null,p_reason:'Preservar exceção'});
 const actual=(await db.query('select id from public.recurrence_segments where space_id=$1 order by id',[f.space])).rows.map(x=>x.id);
 assert.deepEqual(actual,[...ids].sort());if(count>1&&order==='desc')assert.notDeepEqual(actual,ids);
 return {f,series,ids,keys,before:await rows(db,f),protectedBefore:await protectedRows(db,f)};
}
function cancelArgs(s,index=0,ordinal='2'){return {p_series_id:s.series,p_segment_id:s.ids[index],p_action:'cancel',p_from_ordinal:ordinal,p_until_ordinal:null,p_reason:'Cancelamento revisado multissegmento'};}
async function assertCancel(db,s,index,ordinal){
 const cut=ordinal==='0'?starts[index]:['2030-04-30','2030-09-10','2031-03-10','2031-09-10'][index];
 const actual=await rows(db,s.f);
 for(let i=0;i<s.ids.length;i++){
  assert.equal(actual[i].id,s.ids[i]);
  if(i<index)assert.equal(digest(actual[i]),digest(s.before[i]),'Segmento anterior não muda');
  else {assert.equal(actual[i].nominal_end,i===index?cut:starts[i]);assert.equal(String(actual[i].end_ordinal),i===index?ordinal:'0');}
 }
 assert.deepEqual(await protectedRows(db,s.f),s.protectedBefore);
 const unique=new Set(),protectedKeys=new Set(s.keys.map(keyText));
 for(const year of [2030,2031]){
  const result=await tx(db,s.f.user,async()=>(await db.query('select public.get_personal_recurrence_calendar($1,null,$2,null,100) r',
   [{from:`${year}-01-01`,to:`${year+1}-01-01`},{series_ids:[s.series]}])).rows[0].r);
  assert.equal(result.coverage.interval_evaluation,'complete');assert.equal(result.coverage.page.has_more,false);
  for(const item of result.items){const k=keyText(item.key);assert.ok(!unique.has(k));unique.add(k);assert.ok(item.nominal_on<cut||protectedKeys.has(k),'Não gerar livre depois do corte');}
 }
 for(const k of protectedKeys)assert.ok(unique.has(k));
 assert.equal((await db.query('select lifecycle from public.recurrence_series where space_id=$1',[s.f.space])).rows[0].lifecycle,'cancelled');
}
const cases=[
 [1,'asc',0,'2'],[2,'asc',0,'2'],[2,'desc',0,'2'],
 [3,'asc',0,'2'],[3,'desc',0,'2'],[3,'asc',1,'2'],[3,'desc',1,'2'],
 [3,'asc',2,'2'],[3,'desc',2,'2'],[4,'zigzag',1,'2'],[3,'asc',1,'0'],[3,'desc',1,'0'],
];
for(const [count,order,index,ordinal] of cases)test(`C04 matriz: ${count} segmentos, UUID ${order}, índice${index}/ordinal${ordinal}`,async()=>{
 const db=await connect();try{const s=await setup(db,count,order),args=cancelArgs(s,index,ordinal),p=await preview(db,s.f,'C04',args),id=randomUUID();
  const eventsBefore=(await db.query('select count(*)::int n from public.recurrence_events where space_id=$1',[s.f.space])).rows[0].n;
  const receipt=await execute(db,s.f,'C04',args,p,id);await assertCancel(db,s,index,ordinal);
  assert.deepEqual(await execute(db,s.f,'C04',args,p,id),{...receipt,replayed:true});
  const divergent={...args,p_reason:'Outro pedido'};
  await assert.rejects(execute(db,s.f,'C04',divergent,{...p,review:{...p.review,arguments:{...divergent,p_expected:p.expected}}},id),{code:'23505',message:'S4_IDEMPOTENCY_CONFLICT'});
  const history=(await db.query('select count(*)::int n from public.recurrence_events where space_id=$1',[s.f.space])).rows[0].n;
  assert.equal(history,eventsBefore+1);assert.equal(receipt.changes.event_ids.length,1);
  assert.deepEqual((await db.query('select result from public.recurrence_operation_receipts where space_id=$1 and request_id=$2',[s.f.space,id])).rows[0].result,receipt);
  assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[s.f.space])).rows[0].n,0);
 }finally{await db.end();}
});

test('C04: pausa/retomada anteriores não mudam ao cancelar caudas futuras',async()=>{
 const db=await connect();try{const s=await setup(db);
  for(const [action,from,to] of [['pause','1','4'],['resume','2','3']])await command(db,s.f,'C04',{...cancelArgs(s),p_action:action,p_from_ordinal:from,p_until_ordinal:to});
  const pauses=(await rows(db,s.f))[0].paused_ordinals;assert.equal(pauses,'{[1,2),[3,4)}');
  s.before=await rows(db,s.f); // Compare cancellation against the already resumed state.
  await command(db,s.f,'C04',cancelArgs(s,1));await assertCancel(db,s,1,'2');assert.equal((await rows(db,s.f))[0].paused_ordinals,pauses);
 }finally{await db.end();}
});
test('C04: evidência e D de futura protegida permanecem efetivos e sem nova postagem',async()=>{
 const db=await connect();try{const s=await setup(db),key=s.keys[1],fact=await bank(db,s.f,'4000');
  await command(db,s.f,'C10',allocateArgs(key,[addition(s.f,fact.entry_id)],{mode:'confirmed',amount_minor:'10000'}));
  const before=digest(await view(db,s.f,key));s.protectedBefore=await protectedRows(db,s.f);
  await command(db,s.f,'C04',cancelArgs(s));await assertCancel(db,s,0,'2');
  const v=await view(db,s.f,key);assert.equal(v.attendance.gross_effective_minor,'4000');assert.equal(v.due.amount_minor,'10000');
  assert.equal(v.attendance.state,'partial');assert.notEqual(digest(v),before,'Revisão da série muda, evidências/ocorrência não');
  assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[s.f.space])).rows[0].n,1);
 }finally{await db.end();}
});
test('C04: revisão obsoleta não deixa evento, recibo ou corte parcial',async()=>{
 const db=await connect();try{const s=await setup(db),args=cancelArgs(s),p=await preview(db,s.f,'C04',args),id=randomUUID();
  await command(db,s.f,'C14',{p_key:s.keys[0],p_override:{name:'Nova revisão'},p_intent:null,p_reason:'Concorrência lógica'});
  await assert.rejects(execute(db,s.f,'C04',args,p,id),{code:'55000',message:'S4_REVIEW_CONFLICT'});
  assert.equal(digest(await rows(db,s.f)),digest(s.before));
  assert.equal((await db.query('select count(*)::int n from public.recurrence_operation_receipts where space_id=$1 and request_id=$2',[s.f.space,id])).rows[0].n,0);
 }finally{await db.end();}
});

for(const first of ['C04','C14'])test(`C04 concorrência real no mesmo espaço: ${first} primeiro`,async()=>{
 const db=await connect(),a=await connect(),b=await connect();let pending;
 try{const s=await setup(db),args=cancelArgs(s),other={p_key:s.keys[0],p_override:{name:'Concorrente'},p_intent:null,p_reason:'Revisão concorrente'};
  const p=await preview(db,s.f,'C04',args),q=await preview(db,s.f,'C14',other,s.keys[0]);
  const one=first==='C04'?invocation('C04',args,p):invocation('C14',other,q);
  const two=first==='C04'?invocation('C14',other,q):invocation('C04',args,p);
  const pid=(await b.query('select pg_backend_pid() p')).rows[0].p;
  for(const client of [a,b]){await client.query('begin');await client.query("set local statement_timeout='8s'");await auth(client,s.f.user);}
  await a.query(one);pending=b.query(two).then(value=>({value}),error=>({error}));
  let waited=false;const end=performance.now()+4000;
  while(performance.now()<end){if((await db.query('select wait_event_type from pg_stat_activity where pid=$1',[pid])).rows[0]?.wait_event_type==='Lock'){waited=true;break;}await pause(20);}
  assert.ok(waited,'Segunda conexão deve aguardar lock real');await a.query('commit');
  assert.equal((await pending).error?.code,'55000');await b.query('rollback');
  if(first==='C04')await assertCancel(db,s,0,'2');else assert.equal(digest(await rows(db,s.f)),digest(s.before));
 }finally{await a.query('rollback');await b.query('rollback');await a.end();await b.end();await db.end();}
});

async function footprint(db,f){
 const tables=['recurrence_space_heads','recurrence_series','recurrence_versions','recurrence_segments','recurrence_version_ranges','recurrence_occurrences','recurrence_events','recurrence_origins','recurrence_allocations','recurrence_allocation_releases','recurrence_refund_proofs','recurrence_operation_receipts'];
 const result={};for(const table of [...tables,'private.recurrence_operation_manifests']){
  const qualified=table.startsWith('private.')?table:`public.${table}`;
  result[table]=(await db.query(`select encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]')::text,'UTF8')),'hex') d from ${qualified} t where space_id=$1`,[f.space])).rows[0].d;
 }return result;
}
test('C04: falha diferida no COMMIT reverte todas as13 estruturas e permite retry original',async()=>{
 const db=await connect();try{const s=await setup(db),args=cancelArgs(s),p=await preview(db,s.f,'C04',args),id=randomUUID(),before=await footprint(db,s.f);
  await db.query(`create function private.test_c04_fail() returns trigger language plpgsql set search_path='' as $$begin if new.actor_id='${s.f.user}'::uuid then raise exception 'C04_TEST_COMMIT_FAILURE' using errcode='23514';end if;return null;end$$;
   revoke all on function private.test_c04_fail() from public,anon,authenticated,service_role;
   create constraint trigger zz_test_c04_fail after insert on private.recurrence_operation_manifests deferrable initially deferred for each row execute function private.test_c04_fail()`);
  await db.query('begin');await db.query("set local statement_timeout='8s'");await auth(db,s.f.user);
  assert.equal((await db.query(invocation('C04',args,p,id))).rows[0].r.command,'C04');
  await assert.rejects(db.query('commit'),{code:'23514',message:'C04_TEST_COMMIT_FAILURE'});await db.query('rollback');
  assert.deepEqual(await footprint(db,s.f),before);
  await db.query('drop trigger zz_test_c04_fail on private.recurrence_operation_manifests;drop function private.test_c04_fail()');
  await execute(db,s.f,'C04',args,p,id);await assertCancel(db,s,0,'2');
 }finally{await db.query('rollback');await db.query('drop trigger if exists zz_test_c04_fail on private.recurrence_operation_manifests;drop function if exists private.test_c04_fail()');await db.end();}
});

test('C02/C03/C05/C14 e Q02-Q05: UUID inverso não define vigência, data ajustada ou ordem histórica',async()=>{
 const db=await connect();try{const s=await setup(db),middle={series_id:s.series,segment_id:s.ids[1],ordinal:'1'},protectedKey={...middle,ordinal:'2'};
  await command(db,s.f,'C14',{p_key:protectedKey,p_override:{name:'Protegida intermediária'},p_intent:null,p_reason:'Congelar versão aplicada'});
  await command(db,s.f,'C02',{p_series_id:s.series,p_segment_id:s.ids[1],p_from_ordinal:'1',p_terms:{...terms(s.f),nature:'subscription'},p_reason:'Revisão prospectiva explícita'});
  assert.equal((await view(db,s.f,middle)).conditions.nature,'subscription');assert.equal((await view(db,s.f,protectedKey)).conditions.nature,'recurring_bill');
  await command(db,s.f,'C05',{p_key:middle,p_adjusted_on:'2030-09-02',p_reason:'Mover agosto para setembro'});
  const moved=await view(db,s.f,middle);assert.equal(moved.nominal_on,'2030-08-10');assert.equal(moved.adjusted_on,'2030-09-02');
  await command(db,s.f,'C03',{p_series_id:s.series,p_segment_id:s.ids[2],p_cutoff_on:'2032-01-10',p_schedule:{frequency:'weekly',anchor_on:'2032-01-10',starts_on:'2032-01-10',ends_before:null},p_terms:terms(s.f),p_reason:'Nova frequência explícita'});
  await tx(db,s.f.user,async()=>{
   const series=(await db.query('select public.get_personal_recurrence_series($1,null,10) r',[s.series])).rows[0].r.items[0];
   assert.deepEqual(series.segments.slice(0,3).map(x=>x.id),s.ids);
   const calendar=(await db.query('select public.get_personal_recurrence_calendar($1,null,$2,null,100) r',[{from:'2030-09-01',to:'2030-10-01'},{series_ids:[s.series]}])).rows[0].r;
   assert.equal(calendar.items.filter(x=>keyText(x.key)===keyText(middle)).length,1);assert.equal(calendar.items[0].adjusted_on,'2030-09-02');
   const history=(await db.query('select public.get_personal_recurrence_history($1,null,null,100) r',[s.series])).rows[0].r.items;
   assert.deepEqual(history.map(x=>BigInt(x.series_revision)),history.map(x=>BigInt(x.series_revision)).sort((a,b)=>a<b?-1:a>b?1:0));
  });
 }finally{await db.end();}
});
