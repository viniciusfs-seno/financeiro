import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,tx,auth} from './helpers/recurrence.mjs';
import {goalBody,planningPrepare,planningCommand,planningPolicy,planningInvocation,planningExecute,planningProjection} from './helpers/planning.mjs';
async function waiting(observer,pid){for(let i=0;i<100;i++){const r=await observer.query('select cardinality(pg_blocking_pids($1))>0 blocked',[pid]);if(r.rows[0].blocked)return;await new Promise(resolve=>setTimeout(resolve,10));}throw Error('Expected real PostgreSQL lock wait not observed');}
for(const sameRequest of [false,true])test(`M3 two real connections ${sameRequest?'same UUID replay':'different UUID stale revision'} serialize without partial effects`,async()=>{
 const a=await connect(),b=await connect(),observer=await connect();let pending;
 try{const f=await fixture(a);const first=await planningPrepare(a,f,'save_goal','goal',goalBody());const second=sameRequest?first:await planningPrepare(a,f,'save_goal','goal',goalBody({name:'Outra meta'}));const request=randomUUID();
  await a.query('begin');await auth(a,f.user);const result=(await a.query(planningInvocation(first,request))).rows[0].r;
  await b.query('begin');await auth(b,f.user);await b.query("set local statement_timeout='8s'");
  pending=b.query(planningInvocation(second,sameRequest?request:randomUUID())).then(r=>({ok:true,result:r.rows[0].r}),error=>({ok:false,error}));
  await waiting(observer,b.processID);await a.query('commit');const other=await pending;
  if(sameRequest){assert.equal(other.ok,true);assert.deepEqual(other.result,{...result,replayed:true});await b.query('commit');}
  else{assert.equal(other.ok,false);assert.equal(other.error.code,'55000');await b.query('rollback');}
  assert.equal((await observer.query("select count(*) from public.planning_resources where space_id=$1 and kind='goal'",[f.space])).rows[0].count,'1');
 }finally{await a.query('rollback');await b.query('rollback');await pending;await a.end();await b.end();await observer.end();}
});
for(const expenseFirst of [true,false])test(`M3 reserve versus S1 real expense, ${expenseFirst?'financial writer':'reserve'} commits first`,async()=>{
 const a=await connect(),b=await connect(),observer=await connect();let pending;
 try{const f=await fixture(a);await tx(a,f.user,async()=>a.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Receita fictícia',null)",[randomUUID(),f.account]));await planningPolicy(a,f,{margin_minor:'0'});const g=await planningCommand(a,f,'save_goal','goal',goalBody());
  const p=await planningPrepare(a,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'80000',coverage:[]});
  await a.query('begin');await auth(a,f.user);
  if(expenseFirst)await a.query("select public.post_personal_movement($1,'expense',$2,null,'50000','2020-01-02','Saída fictícia',null)",[randomUUID(),f.account]);else await a.query(planningInvocation(p));
  await b.query('begin');await auth(b,f.user);await b.query("set local statement_timeout='8s'");
  pending=(expenseFirst?b.query(planningInvocation(p)):b.query("select public.post_personal_movement($1,'expense',$2,null,'50000','2020-01-02','Saída fictícia',null)",[randomUUID(),f.account])).then(r=>({ok:true,result:r.rows[0]}),error=>({ok:false,error}));
  await waiting(observer,b.processID);await a.query('commit');const other=await pending;
  if(expenseFirst){assert.equal(other.ok,false);assert.equal(other.error.code,'55000');await b.query('rollback');}
  else{assert.equal(other.ok,true);await b.query('commit');assert.equal((await planningProjection(observer,f)).conservative.minimum_minor,'-30000');}
  assert.equal((await observer.query("select count(*) from public.planning_resources where space_id=$1 and kind='reserve'",[f.space])).rows[0].count,expenseFirst?'0':'1');
 }finally{await a.query('rollback');await b.query('rollback');await pending;await a.end();await b.end();await observer.end();}
});
test('M3 reserve against another reserve cannot double-use account capacity',async()=>{
 const db=await connect();try{const f=await fixture(db);await tx(db,f.user,async()=>db.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Receita fictícia',null)",[randomUUID(),f.account]));await planningPolicy(db,f,{margin_minor:'0'});const g=await planningCommand(db,f,'save_goal','goal',goalBody());const p=await planningPrepare(db,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'80000',coverage:[]});
  await planningExecute(db,f,p);await assert.rejects(planningExecute(db,f,p),{code:'55000'});assert.equal((await planningProjection(db,f)).conservative.budget_minor,'20000');
 }finally{await db.end();}
});
test('M3 concurrent distinct reserve intentions observe a real lock and cannot spend the same coverage twice',async()=>{
 const a=await connect(),b=await connect(),observer=await connect();let pending;
 try{const f=await fixture(a);await tx(a,f.user,async()=>a.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Renda fictícia',null)",[randomUUID(),f.account]));await planningPolicy(a,f,{margin_minor:'0'});const g=await planningCommand(a,f,'save_goal','goal',goalBody());
  const p=await planningPrepare(a,f,'reserve','reserve',{goal_id:g.resource_id,account_id:f.account,amount_minor:'80000',coverage:[]});
  await a.query('begin');await auth(a,f.user);await a.query(planningInvocation(p));await b.query('begin');await auth(b,f.user);await b.query("set local statement_timeout='8s'");
  pending=b.query(planningInvocation(p)).then(()=>null,e=>e);await waiting(observer,b.processID);await a.query('commit');assert.equal((await pending).code,'55000');await b.query('rollback');assert.equal((await planningProjection(observer,f)).conservative.budget_minor,'20000');
 }finally{await a.query('rollback');await b.query('rollback');await pending;await a.end();await b.end();await observer.end();}
});
for(const writer of ['S1 correction','S2 refund','S3 undo'])for(const financialFirst of [true,false])test(`M3 C0/C1 versus ${writer}, ${financialFirst?'financial':'planning'} COMMIT first`,async()=>{
 const a=await connect(),b=await connect(),observer=await connect();let pending;
 try{const f=await fixture(a);let change;
  if(writer==='S1 correction'){
   const receipt=await tx(a,f.user,async()=>(await a.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Renda fictícia',null)",[randomUUID(),f.account])).rows[0].post_personal_movement);
   change=db=>db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),receipt.entry_id,'Correção concorrente fictícia']);
  }else if(writer==='S2 refund'){
   const cc=(db,card,revision,action,data)=>db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),card,String(revision),action,data]);
   const card=await tx(a,f.user,async()=>(await cc(a,null,0,'create',{name:'Cartão de corrida M3',closing_day:10,due_day:17})).rows[0].r);
   const purchase=await tx(a,f.user,async()=>(await cc(a,card.card_id,1,'purchase',{amount_minor:'10000',effective_on:'2020-01-02'})).rows[0].r);
   change=db=>cc(db,card.card_id,2,'refund',{amount_minor:'10000',effective_on:'2020-01-02',description:'Devolução concorrente',purchase_root_id:purchase.transaction_id});
  }else{
   const data={version:1,account_id:f.account,file_digest:randomUUID().replaceAll('-','').repeat(2),source_digest:null,parser:'s3:1:csv',mapping:null,rows:[{ordinal:1,decision:'expense',date:'2020-01-02',amount_minor:'-4000',description:'Importada M3 fictícia',external_id:null,entry_id:null,category_id:null,reason:null,distinct:false}]};
   const batch=await tx(a,f.user,async()=>{const snapshot=(await a.query('select public.preview_personal_import($1) r',[data])).rows[0].r;return(await a.query('select public.confirm_personal_import($1,$2) r',[randomUUID(),{...data,snapshot}])).rows[0].r;});
   change=db=>db.query('select public.undo_personal_import($1,$2,$3,false)',[randomUUID(),batch.batch_id,'Desfazer concorrente fictício']);
  }
  const prepared=await planningPrepare(a,f,'save_goal','goal',goalBody());await a.query('begin');await auth(a,f.user);await a.query("set local statement_timeout='8s'");
  if(financialFirst)await change(a);else await a.query(planningInvocation(prepared));
  await b.query('begin');await auth(b,f.user);await b.query("set local statement_timeout='8s'");pending=(financialFirst?b.query(planningInvocation(prepared)):change(b)).then(()=>({ok:true}),error=>({ok:false,error}));
  await waiting(observer,b.processID);await a.query('commit');const other=await pending;if(financialFirst){assert.equal(other.ok,false);assert.equal(other.error.code,'55000');await b.query('rollback');}else{assert.equal(other.ok,true);await b.query('commit');}
  assert.equal((await observer.query("select count(*) from public.planning_resources where space_id=$1 and kind='goal'",[f.space])).rows[0].count,financialFirst?'0':'1');
 }finally{await a.query('rollback');await b.query('rollback');await pending;await a.end();await b.end();await observer.end();}
});
for(const contextFirst of [true,false])test(`M3 context lock and financial-day revalidation, ${contextFirst?'context':'planning'} first`,async()=>{
 const a=await connect(),b=await connect(),observer=await connect();let pending;
 try{const f=await fixture(a),p=await planningPrepare(a,f,'save_goal','goal',goalBody());const change=async db=>{await db.query('reset role');return db.query("update public.financial_spaces set timezone='Pacific/Kiritimati' where id=$1",[f.space]);};
  await a.query('begin');await auth(a,f.user);if(contextFirst)await change(a);else await a.query(planningInvocation(p));
  await b.query('begin');await auth(b,f.user);await b.query("set local statement_timeout='8s'");pending=(contextFirst?b.query(planningInvocation(p)):change(b)).then(()=>({ok:true}),error=>({ok:false,error}));
  await waiting(observer,b.processID);await a.query('commit');const other=await pending;
  if(contextFirst){assert.equal(other.ok,false);assert.equal(other.error.code,'55000');await b.query('rollback');}else{assert.equal(other.ok,true);await b.query('commit');}
 }finally{await a.query('rollback');await b.query('rollback');await pending;await a.end();await b.end();await observer.end();}
});
test('M3 concurrent goals cannot reuse one auxiliary transfer proof after a real wait',async()=>{
 const a=await connect(),b=await connect(),observer=await connect();let pending;
 try{const f=await fixture(a);await tx(a,f.user,async()=>a.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Renda fictícia',null)",[randomUUID(),f.account]));
  const account=await tx(a,f.user,async()=>(await a.query("select public.create_personal_asset_account($1,'Outra conta própria','0','2020-01-01') r",[randomUUID()])).rows[0].r);
  const transfer=await tx(a,f.user,async()=>(await a.query("select public.post_personal_movement($1,'transfer',$2,$3,'10000','2020-01-02','Referência fictícia',null) r",[randomUUID(),f.account,account.account_id])).rows[0].r);
  const one=await planningCommand(a,f,'save_goal','goal',goalBody()),two=await planningCommand(a,f,'save_goal','goal',goalBody());
  const p=await planningPrepare(a,f,'proof','proof',{goal_id:one.resource_id,entry_id:transfer.entry_id,active:true}),q=await planningPrepare(a,f,'proof','proof',{goal_id:two.resource_id,entry_id:transfer.entry_id,active:true});
  await a.query('begin');await auth(a,f.user);await a.query(planningInvocation(p));await b.query('begin');await auth(b,f.user);await b.query("set local statement_timeout='8s'");pending=b.query(planningInvocation(q)).then(()=>null,e=>e);
  await waiting(observer,b.processID);await a.query('commit');assert.equal((await pending).code,'55000');await b.query('rollback');assert.equal((await observer.query("select count(*) from public.planning_resources where space_id=$1 and kind='proof'",[f.space])).rows[0].count,'1');
 }finally{await a.query('rollback');await b.query('rollback');await pending;await a.end();await b.end();await observer.end();}
});
