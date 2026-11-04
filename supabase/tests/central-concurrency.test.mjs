import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import {connect} from '../../scripts/local-db.mjs';
import {auth,fixture,create,preview,invocation,bank,addition,allocateArgs} from './helpers/recurrence.mjs';
import {centralCreate,centralPrepare,centralInvocation,centralView,createData} from './helpers/central.mjs';
const reason='Decisão concorrente fictícia';
async function race(f,first,second,expected){const a=await connect(),b=await connect(),observer=await connect();try{
 const pid=(await b.query('select pg_backend_pid() pid')).rows[0].pid;
 for(const db of [a,b]){await db.query('begin');await db.query("set local statement_timeout='8s'");await auth(db,f.user);}
 const one=(await a.query(first)).rows[0].r,pending=b.query(second).then(v=>({value:v.rows[0].r}),error=>({error}));
 const deadline=performance.now()+4000;let waited=false;while(performance.now()<deadline){if((await observer.query('select wait_event_type from pg_stat_activity where pid=$1',[pid])).rows[0]?.wait_event_type==='Lock'){waited=true;break;}await pause(20);}
 assert.equal(waited,true,'The competing real transaction must wait on a lock');await a.query('commit');const two=await pending;
 if(expected){assert.equal(two.error?.code,expected);await b.query('rollback');}else{if(two.error)throw two.error;await b.query('commit');}
 return{one,two:two.value};
 }finally{await a.query('rollback');await b.query('rollback');await a.end();await b.end();await observer.end();}}
for(const first of ['central','M1'])test(`Central claim race both engines: ${first} first, no split origin or partial commit`,async()=>{
 const db=await connect();try{const f=await fixture(db),made=await create(db,f),key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'},p=await centralCreate(db,f),fact=await bank(db,f),data={allocations:[addition(f,fact.entry_id)],accept_excess:false,reason},margs=allocateArgs(key,data.allocations),cp=await centralPrepare(db,f,'allocate',p.obligation_id,data),mp=await preview(db,f,'C10',margs,key);
  const cc=centralInvocation('allocate',p.obligation_id,data,cp),mc=invocation('C10',margs,mp);
  await race(f,first==='central'?cc:mc,first==='central'?mc:cc,'55000');
  assert.equal((await db.query('select count(*)::int n from private.central_origin_claims where space_id=$1',[f.space])).rows[0].n,1);
  assert.equal((await db.query('select (select count(*) from public.payable_allocations where space_id=$1)+(select count(*) from public.recurrence_allocations where space_id=$1) n',[f.space])).rows[0].n,'1');
 }finally{await db.end();}
});
test('Central replay simultaneous: same UUID/payload waits for COMMIT and returns exact receipt',async()=>{
 const db=await connect();try{const f=await fixture(db),data=createData(f),p=await centralPrepare(db,f,'create',null,data),q=centralInvocation('create',null,data,p,randomUUID()),r=await race(f,q,q);
  assert.deepEqual(r.two,{...r.one,replayed:true});assert.equal((await db.query('select count(*)::int n from public.payable_obligations where space_id=$1',[f.space])).rows[0].n,1);
 }finally{await db.end();}
});
for(const first of ['S1','central'])test(`Central C0/C1: correction of bank evidence, ${first} first`,async()=>{
 const db=await connect();try{const f=await fixture(db),made=await centralCreate(db,f),fact=await bank(db,f),data={allocations:[addition(f,fact.entry_id)],accept_excess:false,reason},p=await centralPrepare(db,f,'allocate',made.obligation_id,data);
  const cc=centralInvocation('allocate',made.obligation_id,data,p),correction={text:'select public.correct_personal_movement($1,$2,$3,$4) r',values:[randomUUID(),fact.entry_id,'Correção fictícia',{version:1,kind:'expense',account_id:f.account,destination_account_id:null,amount_minor:'3000',effective_on:'2020-01-02',description:'Substituto fictício',category_id:null}]};
  await race(f,first==='S1'?correction:cc,first==='S1'?cc:correction,first==='S1'?'55000':null);
  const v=await centralView(db,f,made.obligation_id);assert.equal(v.attendance.gross_effective_minor,'0');if(first==='central')assert.equal(v.attendance.needs_review,true);
 }finally{await db.end();}
});
