import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect } from '../../scripts/local-db.mjs';

const call='select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) as value';
const params=(overrides={})=>Object.values({key:randomUUID(),space:'Espaço fictício',zone:'America/Sao_Paulo',account:'Conta manual fictícia',amount:'100000',date:'2020-01-02',...overrides});
async function identity(db,user) {
  await db.query('set local role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user??'']);
}
async function user(db) {const id=randomUUID();await db.query('reset role');await db.query('insert into auth.users(id) values($1)',[id]);return id;}
async function complete(db,args=params()) {return (await db.query(call,args)).rows[0].value;}
async function context(db) {return (await db.query('select public.get_personal_onboarding_context() as value')).rows[0].value;}
async function snapshot(db) {return (await db.query('select public.get_personal_account_snapshot() as value')).rows[0].value;}
async function waitForLock(monitor,target) {
  const deadline=Date.now()+5000;
  while(Date.now()<deadline) {
    if((await monitor.query("select 1 from pg_stat_activity where application_name=$1 and wait_event_type='Lock'",[target])).rowCount)return;
    await new Promise(resolve=>setTimeout(resolve,25));
  }
  assert.fail('A segunda conexão deve realmente aguardar o lock');
}
async function rejected(db,sql,args,code,detail) {
  await db.query('savepoint expected_failure');
  try {await assert.rejects(db.query(sql,args),error=>error.code===code&&(!detail||error.detail===detail));}
  finally {await db.query('rollback to savepoint expected_failure');}
}
function scenario(name,fn) {test(`S1-B: ${name}`,async()=>{
  const db=await connect();
  try {await db.query('begin');const actor=await user(db);await identity(db,actor);await fn(db,actor);await db.query('set constraints all immediate');}
  finally {await db.query('rollback');await db.end();}
});}

scenario('onboarding atômico, abertura não é receita e corte inclusivo',async(db)=>{
  assert.equal((await context(db)).state,'not_started');
  const result=await complete(db);
  assert.equal(result.replayed,false);
  assert.equal((await context(db)).space_id,result.space_id);
  const data=await snapshot(db);
  assert.equal(data.total_balance_minor,'100000');assert.equal(data.accounts.length,1);
  assert.equal(data.opening.amount_minor,'100000');assert.equal(data.opening.effective_on,'2020-01-02');
  assert.equal((await db.query('select count(*) from public.memberships')).rows[0].count,'1');
  assert.equal((await db.query('select count(*) from public.technical_accounts')).rows[0].count,'3');
  const balances=(await db.query('select * from public.account_balances_as_of($1,$2)',[result.space_id,'2020-01-02'])).rows;
  assert.equal(balances.find(a=>a.kind==='income').balance_minor,'0');
  assert.equal(balances.find(a=>a.kind==='equity').balance_minor,'100000');
  assert.ok((await db.query('select * from public.account_balances_as_of($1,$2)',[result.space_id,'2020-01-01'])).rows.every(a=>a.balance_minor==='0'));
  const total=await db.query('select count(*) as lines,sum(amount_minor) as total from public.journal_lines');
  assert.deepEqual(total.rows[0],{lines:'2',total:'0'});
});
scenario('zero conserva data sem criar evento, cabeçalho ou linha',async(db)=>{
  const result=await complete(db,params({amount:'0'}));assert.equal(result.opening_entry_id,null);
  assert.equal((await snapshot(db)).total_balance_minor,'0');assert.equal((await snapshot(db)).opening,null);
  assert.equal((await db.query('select count(*) from public.journal_entries')).rows[0].count,'0');
  assert.equal((await db.query('select count(*) from public.journal_lines')).rows[0].count,'0');
  assert.equal((await db.query('select request_payload from public.personal_space_bootstraps')).rows[0].request_payload.opening_on,'2020-01-02');
});
scenario('validação estrita não deixa espaços parciais',async(db)=>{
  for(const changes of [{key:null},{space:null},{space:' '},{space:'😀'.repeat(101)},{zone:null},{zone:'EST'},
    {zone:'Fake/Timezone'},{zone:'+03'},{account:''},{amount:null},{amount:'-1'},{amount:'00'},
    {amount:'1.00'},{amount:'1e2'},{amount:'900000000000001'},{amount:'9'.repeat(100)},
    {date:null},{date:'infinity'},{date:'1899-12-31'},{date:'9999-12-31'}]) {
    await rejected(db,call,params(changes),'22023','INVALID_INPUT');
    assert.equal((await context(db)).state,'not_started');
  }
});
scenario('retry normalizado, conflito e sucesso após rename/archive',async(db)=>{
  const args=params({space:' Espaço fictício ',account:' Conta manual fictícia '});
  const first=await complete(db,args);const normalized=[...args];normalized[1]=normalized[1].trim();normalized[3]=normalized[3].trim();
  await db.query('update public.accounts set name=$1,archived_at=now() where id=$2',['Outro rótulo',first.first_asset_account_id]);
  const replay=await complete(db,normalized);assert.deepEqual({...replay,replayed:false},first);assert.equal(replay.replayed,true);
  await rejected(db,call,[...normalized.slice(0,4),'1',normalized[5]],'23505','IDEMPOTENCY_CONFLICT');
  await rejected(db,call,params(),'23505','ONBOARDING_ALREADY_COMPLETED');
  assert.equal((await snapshot(db)).total_balance_minor,'100000');assert.ok((await snapshot(db)).accounts[0].archived_at);
  assert.equal((await db.query('select count(*) from public.journal_entries')).rows[0].count,'1');
});
scenario('RLS A/B/anon, grants privados e proteção de contas técnicas',async(db,a)=>{
  const first=await complete(db);const b=await user(db);await identity(db,b);await complete(db,params({amount:'1'}));
  assert.equal((await snapshot(db)).total_balance_minor,'1');
  for(const table of ['personal_space_bootstraps','technical_accounts']) {
    const rows=(await db.query(`select space_id from public.${table}`)).rows;
    assert.ok(rows.every(r=>r.space_id!==first.space_id));
    for(const sql of [`insert into public.${table} default values`,`update public.${table} set space_id=space_id`,`delete from public.${table}`]) await rejected(db,sql,[],'42501');
  }
  await identity(db,a);
  const tech=(await db.query('select account_id from public.technical_accounts where space_id=$1',[first.space_id])).rows[0].account_id;
  await rejected(db,'update public.accounts set name=$1 where id=$2',['Mudança',tech],'23514','TECHNICAL_ACCOUNT_PROTECTED');
  await rejected(db,'update public.accounts set archived_at=now() where id=$1',[tech],'23514','TECHNICAL_ACCOUNT_PROTECTED');
  await db.query('reset role');await rejected(db,'delete from public.accounts where id=$1',[tech],'23514','TECHNICAL_ACCOUNT_PROTECTED');
  await identity(db,null);
  await rejected(db,call,params(),'28000','AUTH_REQUIRED');
  await rejected(db,'select public.get_personal_onboarding_context()',[],'28000');
  assert.equal((await db.query('select * from public.personal_space_bootstraps')).rowCount,0);
  await db.query('set local role anon');
  for(const sql of [call,'select public.get_personal_onboarding_context()','select public.get_personal_account_snapshot()',
    'select * from public.personal_space_bootstraps','select * from public.technical_accounts']) await rejected(db,sql,sql===call?params():[],'42501');
});
scenario('legado não é adotado e espaços extras não substituem vínculo',async(db,a)=>{
  const other=await user(db);await identity(db,other);
  for(let i=0;i<2;i++) {
    await db.query('insert into public.financial_spaces(owner_user_id,name) values($1,$2)',[other,'Legado fictício']);
    assert.equal((await context(db)).state,'legacy_review_required');
    await rejected(db,call,params(),'55000','LEGACY_SPACE_REVIEW_REQUIRED');
  }
  await identity(db,a);const first=await complete(db);
  await db.query('insert into public.financial_spaces(owner_user_id,name) values($1,$2)',[a,'Outro espaço S0']);
  assert.equal((await context(db)).space_id,first.space_id);
});
scenario('falha em cada estágio reverte todo o bootstrap',async(db,actor)=>{
  const stages=[['financial_spaces','true'],['memberships','true'],
    ...['equity','income','expense','asset'].map(kind=>['accounts',`new.kind='${kind}'`]),
    ...['opening_equity','general_income','general_expense'].map(p=>['technical_accounts',`new.purpose='${p}'`]),
    ['journal_entries','true'],['journal_lines','new.amount_minor>0'],['journal_lines','new.amount_minor<0'],['personal_space_bootstraps','true']];
  for(const [table,condition] of stages) {
    await db.query('reset role');await db.query('savepoint injection');
    await db.query(`create function private.s1b_test_failure() returns trigger language plpgsql set search_path='' as $$ begin
      raise exception 'Injected synthetic failure' using errcode='23514'; end $$`);
    await db.query(`create trigger zz_s1b_fault after insert on public.${table} for each row when (${condition}) execute function private.s1b_test_failure()`);
    await identity(db,actor);
    await rejected(db,call,params(),'23514');
    assert.equal((await db.query('select count(*) from public.financial_spaces')).rows[0].count,'0');
    await db.query('rollback to savepoint injection');
  }
});
scenario('restrição diferida recusa conclusão sem contas técnicas',async(db,a)=>{
  await db.query('reset role');await db.query('savepoint broken');
  const space=randomUUID(),asset=randomUUID();
  await db.query('insert into public.financial_spaces(id,owner_user_id,name) values($1,$2,$3)',[space,a,'Parcial fictício']);
  await db.query("insert into public.accounts(id,space_id,kind,name) values($1,$2,'asset','Conta fictícia')",[asset,space]);
  await db.query(`insert into public.personal_space_bootstraps(user_id,space_id,first_asset_account_id,request_id,request_payload)
    values($1,$2,$3,$4,$5)`,[a,space,asset,randomUUID(),{version:1,currency:'BRL',opening_amount_minor:'0',opening_on:'2020-01-02'}]);
  await assert.rejects(db.query('set constraints all immediate'),{code:'23514'});await db.query('rollback to savepoint broken');
});
scenario('snapshot textual exato, fuso validado e futuro excluído',async(db)=>{
  const result=await complete(db,params({zone:'Pacific/Kiritimati',amount:'900000000000000'}));
  const equity=(await db.query("select account_id from public.technical_accounts where space_id=$1 and purpose='opening_equity'",[result.space_id])).rows[0].account_id;
  for(let i=0;i<10;i++) await db.query('select public.post_financial_event($1,$2,$3,$4,$5,$6,$7,$8)',
    [result.space_id,'opening',result.first_asset_account_id,equity,'900000000000000','2020-01-02','Sintético',`large-${i}`]);
  await db.query('select public.post_financial_event($1,$2,$3,$4,$5,$6,$7,$8)',
    [result.space_id,'opening',result.first_asset_account_id,equity,'1','2020-01-02','Sintético','centavo']);
  await db.query('select public.post_financial_event($1,$2,$3,$4,$5,$6,$7,$8)',
    [result.space_id,'opening',result.first_asset_account_id,equity,'7','9999-12-31','Futuro sintético','future']);
  const data=await snapshot(db);assert.equal(data.total_balance_minor,'9900000000000001');
  assert.equal(data.accounts[0].balance_minor,'9900000000000001');
  assert.equal(data.as_of,(await db.query("select (statement_timestamp() at time zone 'Pacific/Kiritimati')::date::text as day")).rows[0].day);
  await db.query("update public.financial_spaces set timezone='Invalid/Zone' where id=$1",[result.space_id]);
  await rejected(db,'select public.get_personal_account_snapshot()',[],'22023','INVALID_INPUT');
});

test('S1-B: concorrência real, rollback e INSERT legado usam o mesmo lock',async()=>{
  const [setup,first,second]=await Promise.all([connect(),connect(),connect()]);
  try {
    const actor=await user(setup),args=params();
    for(const db of [first,second]) {await db.query('begin');await db.query("set local statement_timeout='15s'");await identity(db,actor);}
    const label=`s1b-${randomUUID()}`;await second.query("select set_config('application_name',$1,true)",[label]);
    const created=await complete(first,args);
    const waiting=complete(second,args).then(value=>({value}),error=>({error}));
    await waitForLock(setup,label);
    await first.query('commit');const replay=await waiting;if(replay.error)throw replay.error;
    assert.equal(replay.value.space_id,created.space_id);assert.equal(replay.value.replayed,true);await second.query('commit');
    for(const mode of ['rollback','legacy','different-key','direct-after-rpc']) {
      const a=await user(setup);for(const db of [first,second]){await db.query('begin');await db.query("set local statement_timeout='15s'");await identity(db,a);}
      await second.query("select set_config('application_name',$1,true)",[label]);
      if(mode==='legacy') await first.query('insert into public.financial_spaces(owner_user_id,name) values($1,$2)',[a,'Legado concorrente']);
      else await complete(first,params());
      const operation=mode==='direct-after-rpc' ? second.query('insert into public.financial_spaces(owner_user_id,name) values($1,$2)',[a,'Espaço S0 extra']) : complete(second,params());
      const pending=operation.then(value=>({value}),error=>({error}));
      await waitForLock(setup,label);await first.query(mode==='rollback'?'rollback':'commit');
      const outcome=await pending;
      if(mode==='legacy'||mode==='different-key'){
        assert.equal(outcome.error?.detail,mode==='legacy'?'LEGACY_SPACE_REVIEW_REQUIRED':'ONBOARDING_ALREADY_COMPLETED');await second.query('rollback');
      } else {if(outcome.error)throw outcome.error;if(mode==='rollback')assert.ok(outcome.value.space_id);await second.query('commit');}
    }
    const a=await user(setup),b=await user(setup);
    await first.query('begin');await identity(first,b);await complete(first,params());
    await second.query('begin');await identity(second,a);await second.query("set local statement_timeout='2s'");
    await rejected(second,'insert into public.financial_spaces(owner_user_id,name) values($1,$2)',[b,'Forjado'],'42501','NOT_AUTHORIZED');
    await first.query('rollback');await second.query('rollback');
  } finally {for(const db of [first,second])await db.query('rollback');await Promise.all([setup.end(),first.end(),second.end()]);}
});
