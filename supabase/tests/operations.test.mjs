import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect } from '../../scripts/local-db.mjs';

const calls={
  category:'select public.create_personal_category($1,$2,$3) as value',
  archive:'select public.archive_personal_category($1,$2) as value',
  account:'select public.create_personal_asset_account($1,$2,$3,$4) as value',
  movement:'select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8) as value',
  classify:'select public.classify_personal_movement($1,$2,$3,$4,$5) as value',
  receipt:'select public.get_personal_operation_receipt($1,$2) as value',
};
const day='2020-01-02';
const movement=(f,changes={})=>Object.values({request:randomUUID(),kind:'expense',account:f.first_asset_account_id,
  destination:null,amount:'3500',date:day,description:'Despesa fictícia',category:null,...changes});
async function identity(db,actor) {
  await db.query('set local role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor??'']);
}
async function invoke(db,name,args) {return (await db.query(calls[name],args)).rows[0].value;}
async function fixture(db,amount='100000',zone='America/Sao_Paulo') {
  await db.query('reset role');const actor=randomUUID();
  await db.query('insert into auth.users(id) values($1)',[actor]);await identity(db,actor);
  const f=(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) as value',
    [randomUUID(),'Espaço fictício C1',zone,'Conta fictícia C1',amount,day])).rows[0].value;
  return {...f,actor};
}
async function rejected(db,sql,args,code,detail) {
  await db.query('savepoint expected_failure');
  try {await assert.rejects(db.query(sql,args),e=>e.code===code&&(!detail||e.detail===detail));}
  finally {await db.query('rollback to savepoint expected_failure');}
}
async function balances(db,f,date=day) {
  return (await db.query('select * from public.account_balances_as_of($1,$2)',[f.space_id,date])).rows;
}
async function journal(db) {
  return (await db.query('select id,entry_id,account_id,amount_minor::text from public.journal_lines order by id')).rows;
}
function scenario(name,fn) {test(`C1: ${name}`,async()=>{
  const db=await connect();
  try {await db.query('begin');const f=await fixture(db);await fn(db,f);await db.query('set constraints all immediate');}
  finally {await db.query('rollback');await db.end();}
});}

scenario('jornada exata, abertura patrimonial, corte e transferência sem duplicar consumo',async(db,f)=>{
  const b=await invoke(db,'account',[randomUUID(),'Segunda fictícia','0',day]);assert.equal(b.entry_id,null);
  const category=await invoke(db,'category',[randomUUID(),'expense',' Alimentação ']);
  const expense=await invoke(db,'movement',movement(f,{category:category.category_id}));
  assert.equal(expense.revision,'1');assert.equal((await balances(db,f)).find(a=>a.id===f.first_asset_account_id).balance_minor,'96500');
  await invoke(db,'movement',movement(f,{kind:'income',amount:'20000',description:'Receita fictícia'}));
  const transfer=await invoke(db,'movement',movement(f,{kind:'transfer',destination:b.account_id,amount:'10000'}));
  assert.equal(transfer.classification_id,null);assert.equal(transfer.revision,null);
  const rows=await balances(db,f);
  assert.equal(rows.find(a=>a.id===f.first_asset_account_id).balance_minor,'106500');
  assert.equal(rows.find(a=>a.id===b.account_id).balance_minor,'10000');
  assert.equal(rows.find(a=>a.kind==='expense').balance_minor,'3500');
  assert.equal(rows.find(a=>a.kind==='income').balance_minor,'20000');
  assert.equal(rows.find(a=>a.kind==='equity').balance_minor,'100000');
  assert.ok((await balances(db,f,'2020-01-01')).every(a=>a.balance_minor==='0'));
  assert.equal((await db.query('select sum(amount_minor)::text as sum from public.journal_lines')).rows[0].sum,'0');
  assert.equal((await db.query('select count(*) from public.technical_accounts')).rows[0].count,'3');
});

scenario('replay normalizado de todas as operações, conflito e recibo isolado',async(db,f)=>{
  const catArgs=[randomUUID(),'expense',' Categoria fictícia '];const c=await invoke(db,'category',catArgs);
  const accountArgs=[randomUUID(),' Conta adicional ','200',day];const a=await invoke(db,'account',accountArgs);
  const m=movement(f,{category:c.category_id,description:' Descrição fictícia '});const posted=await invoke(db,'movement',m);
  const cls=[randomUUID(),posted.entry_id,null,'1',' Remoção fictícia '];const change=await invoke(db,'classify',cls);
  assert.equal(change.revision,'2');
  const ar=[randomUUID(),c.category_id];await invoke(db,'archive',ar);
  await db.query('update public.accounts set name=$1,archived_at=now() where id in ($2,$3)',['Nome alterado',a.account_id,f.first_asset_account_id]);
  for(const [name,args,result,index] of [['category',catArgs,c,2],['account',accountArgs,a,1],['movement',m,posted,6],['classify',cls,change,4]]) {
    const normalized=[...args];normalized[index]=normalized[index].trim();
    const replay=await invoke(db,name,normalized);assert.deepEqual({...replay,replayed:false},result);
    const bad=[...args];bad[index]='Conteúdo divergente';
    await rejected(db,calls[name],bad,'23505','IDEMPOTENCY_CONFLICT');
  }
  assert.equal((await invoke(db,'archive',ar)).replayed,true);
  const recovered=await invoke(db,'receipt',['movement_post',m[0]]);
  assert.equal(recovered.state,'found');assert.equal(recovered.result.classification_id,posted.classification_id);
  assert.equal(recovered.result.revision,'1'); // never overwrite later revision 2
  assert.equal((await invoke(db,'receipt',['movement_post',randomUUID()])).state,'not_found');
  assert.equal((await db.query('select count(*) from public.line_category_events')).rows[0].count,'2');
  await rejected(db,calls.archive,[randomUUID(),c.category_id],'22023','RESOURCE_NOT_AVAILABLE');
});

scenario('categorias opcionais, unicidade incluindo arquivo, motivo/CAS e diário imutável',async(db,f)=>{
  const a=await invoke(db,'category',[randomUUID(),'expense','Lazer']);
  const b=await invoke(db,'category',[randomUUID(),'expense','Saúde']);
  await invoke(db,'category',[randomUUID(),'income','Lazer']); // different kind allowed
  await rejected(db,calls.category,[randomUUID(),'expense',' lazer '],'23505','CATEGORY_EXISTS');
  const p=await invoke(db,'movement',movement(f));const original=await journal(db);
  const r=await invoke(db,'classify',[randomUUID(),p.entry_id,a.category_id,'1','Classificação fictícia']);assert.equal(r.revision,'2');
  await rejected(db,calls.classify,[randomUUID(),p.entry_id,b.category_id,'1','Conflito fictício'],'55000','CLASSIFICATION_CONFLICT');
  await rejected(db,calls.classify,[randomUUID(),p.entry_id,a.category_id,'2','Sem mudança'],'22023','INVALID_INPUT');
  await rejected(db,calls.classify,[randomUUID(),p.entry_id,b.category_id,'2',' '],'22023','INVALID_INPUT');
  await invoke(db,'archive',[randomUUID(),a.category_id]);
  await rejected(db,calls.category,[randomUUID(),'expense','LAZER'],'23505','CATEGORY_EXISTS');
  await rejected(db,calls.movement,movement(f,{category:a.category_id}),'22023','RESOURCE_NOT_AVAILABLE');
  await invoke(db,'classify',[randomUUID(),p.entry_id,b.category_id,'2','Mudança fictícia']);
  assert.deepEqual(await journal(db),original);
  const opening=f.opening_entry_id;
  await rejected(db,calls.classify,[randomUUID(),opening,b.category_id,'0','Não aplicável'],'22023','NOT_APPLICABLE');
});

scenario('legado elegível revisão zero e reclassificação após arquivo da conta',async(db,f)=>{
  const c=await invoke(db,'category',[randomUUID(),'expense','Categoria legado']);
  const tech=(await db.query("select account_id from public.technical_accounts where purpose='general_expense'")).rows[0].account_id;
  const e=(await db.query('select public.post_financial_event($1,$2,$3,$4,$5,$6,$7,$8) as id',
    [f.space_id,'expense',tech,f.first_asset_account_id,'1',day,'Legado fictício',randomUUID()])).rows[0].id;
  await db.query('update public.accounts set archived_at=now() where id=$1',[f.first_asset_account_id]);
  const result=await invoke(db,'classify',[randomUUID(),e,c.category_id,'0','Primeira classificação legado']);
  assert.equal(result.revision,'1');
  assert.equal((await db.query('select source from public.line_category_events where id=$1',[result.classification_id])).rows[0].source,'reclassify');
});

scenario('validação estrita, saldo negativo permitido e data/fuso no servidor',async(db,f)=>{
  const tech=(await db.query("select account_id from public.technical_accounts where purpose='general_income'")).rows[0].account_id;
  for(const changes of [{request:null},{kind:null},{kind:'opening'},{amount:'0'},{amount:'-1'},{amount:'01'},
    {amount:'1.1'},{amount:'1e2'},{amount:'900000000000001'},{amount:'9'.repeat(100)},
    {date:null},{date:'infinity'},{date:'1899-12-31'},{date:'9999-12-31'},
    {description:'😀'.repeat(301)},{kind:'transfer',destination:f.first_asset_account_id},
    {destination:randomUUID()},{account:null}]) await rejected(db,calls.movement,movement(f,changes),'22023','INVALID_INPUT');
  for(const changes of [{account:tech},{account:randomUUID()}])
    await rejected(db,calls.movement,movement(f,changes),'22023','RESOURCE_NOT_AVAILABLE');
  for(const amount of ['-1','00','1e2','900000000000001'])
    await rejected(db,calls.account,[randomUUID(),'Conta inválida',amount,day],'22023','INVALID_INPUT');
  await invoke(db,'movement',movement(f,{amount:'100001'}));
  assert.equal((await balances(db,f)).find(a=>a.id===f.first_asset_account_id).balance_minor,'-1');
  await db.query("update public.financial_spaces set timezone='Pacific/Kiritimati' where id=$1",[f.space_id]);
  const today=(await db.query("select (statement_timestamp() at time zone 'Pacific/Kiritimati')::date::text as day")).rows[0].day;
  await invoke(db,'movement',movement(f,{date:today,amount:'1'}));
  await db.query("update public.financial_spaces set timezone='Invalid/Zone' where id=$1",[f.space_id]);
  await rejected(db,calls.movement,movement(f),'22023','INVALID_INPUT');
});

scenario('RLS A/B/anon, contexto e grants de cada tabela/RPC/função privada',async(db,f)=>{
  const a=await invoke(db,'category',[randomUUID(),'expense','Categoria de A']);
  const mArgs=movement(f,{category:a.category_id});const m=await invoke(db,'movement',mArgs);
  const b=await fixture(db);await invoke(db,'category',[randomUUID(),'expense','Categoria de B']);
  for(const table of ['categories','line_category_events','personal_operation_receipts']) {
    assert.ok((await db.query(`select space_id from public.${table}`)).rows.every(r=>r.space_id===b.space_id));
    for(const sql of [`insert into public.${table} default values`,`update public.${table} set space_id=space_id`,`delete from public.${table}`])
      await rejected(db,sql,[],'42501');
  }
  for(const [name,args] of [['archive',[randomUUID(),a.category_id]],['classify',[randomUUID(),m.entry_id,null,'1','Ataque fictício']],
    ['movement',movement(b,{account:f.first_asset_account_id})],['movement',movement(b,{category:a.category_id})]])
    await rejected(db,calls[name],args,'22023','RESOURCE_NOT_AVAILABLE');
  assert.equal((await invoke(db,'receipt',['movement_post',mArgs[0]])).state,'not_found');
  await identity(db,null);
  const attempts=[['category',[randomUUID(),'expense','Anônimo']],['account',[randomUUID(),'Conta','0',day]],
    ['movement',mArgs],['archive',[randomUUID(),a.category_id]],['classify',[randomUUID(),m.entry_id,null,'1','Motivo']],
    ['receipt',['movement_post',mArgs[0]]]];
  for(const [name,args] of attempts) await rejected(db,calls[name],args,'28000','AUTH_REQUIRED');
  await db.query('reset role');
  const noBootstrap=randomUUID();await db.query('insert into auth.users(id) values($1)',[noBootstrap]);await identity(db,noBootstrap);
  for(const [name,args] of attempts) await rejected(db,calls[name],args,'55000','CONTEXT_NOT_READY');
  await identity(db,f.actor);
  const privateGrants=(await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='private' and has_function_privilege('authenticated',p.oid,'execute')`)).rows;
  assert.deepEqual(privateGrants,[]);
  await db.query('set local role anon');
  for(const [name,args] of [['category',[randomUUID(),'expense','Anon']],['archive',[randomUUID(),a.category_id]],
    ['account',[randomUUID(),'Anon','0',day]],['movement',mArgs],['classify',[randomUUID(),m.entry_id,null,'1','Anon']],
    ['receipt',['movement_post',mArgs[0]]]]) await rejected(db,calls[name],args,'42501');
  for(const table of ['categories','line_category_events','personal_operation_receipts'])
    await rejected(db,`select * from public.${table}`,[],'42501');
});

scenario('falha em cada estágio financeiro/classificação/recibo reverte tudo',async(db,f)=>{
  const stages=[['accounts','true','account'],['journal_entries','true','movement'],
    ['journal_lines','new.amount_minor>0','movement'],['journal_lines','new.amount_minor<0','movement'],
    ['line_category_events','true','movement'],['personal_operation_receipts','true','movement'],
    ['journal_entries','true','account'],['journal_lines','true','account'],['personal_operation_receipts','true','account'],
    ['categories','true','category'],['personal_operation_receipts','true','category']];
  for(const [table,condition,operation] of stages) {
    await identity(db,f.actor);
    const before=await journal(db);
    const counts=(await db.query(`select (select count(*) from public.accounts) a,
      (select count(*) from public.categories) c,(select count(*) from public.personal_operation_receipts) r,
      (select count(*) from public.line_category_events) l`)).rows[0];
    await db.query('reset role');await db.query('savepoint injection');
    await db.query(`create function private.c1_test_failure() returns trigger language plpgsql set search_path='' as $$
      begin raise exception 'Injected synthetic failure' using errcode='23514'; end $$`);
    await db.query(`create trigger zz_c1_failure after insert on public.${table} for each row when (${condition}) execute function private.c1_test_failure()`);
    await identity(db,f.actor);
    const args=operation==='movement'?movement(f):operation==='account'?[randomUUID(),'Conta atômica','100',day]:[randomUUID(),'expense','Categoria atômica'];
    await rejected(db,calls[operation],args,'23514');
    assert.deepEqual(await journal(db),before);
    assert.deepEqual((await db.query(`select (select count(*) from public.accounts) a,
      (select count(*) from public.categories) c,(select count(*) from public.personal_operation_receipts) r,
      (select count(*) from public.line_category_events) l`)).rows[0],counts);
    await db.query('rollback to savepoint injection');
  }
  const cat=await invoke(db,'category',[randomUUID(),'expense','Classificação atômica']);
  const posted=await invoke(db,'movement',movement(f));
  for(const [operation,table,event,args] of [
    ['classify','line_category_events','insert',[randomUUID(),posted.entry_id,cat.category_id,'1','Motivo fictício']],
    ['classify','personal_operation_receipts','insert',[randomUUID(),posted.entry_id,cat.category_id,'1','Motivo fictício']],
    ['archive','categories','update',[randomUUID(),cat.category_id]],
    ['archive','personal_operation_receipts','insert',[randomUUID(),cat.category_id]],
  ]) {
    await db.query('reset role');await db.query('savepoint metadata_injection');
    await db.query(`create function private.c1_metadata_failure() returns trigger language plpgsql set search_path='' as $$
      begin raise exception 'Injected synthetic failure' using errcode='23514'; end $$`);
    await db.query(`create trigger zz_c1_failure after ${event} on public.${table} for each row execute function private.c1_metadata_failure()`);
    await identity(db,f.actor);await rejected(db,calls[operation],args,'23514');
    assert.equal((await db.query('select archived_at from public.categories where id=$1',[cat.category_id])).rows[0].archived_at,null);
    assert.equal((await db.query('select count(*) from public.line_category_events')).rows[0].count,'1');
    await db.query('rollback to savepoint metadata_injection');
  }
});

scenario('constraints diferidas recusam recibo/revisão forjados e referências cruzadas',async(db,f)=>{
  const c=await invoke(db,'category',[randomUUID(),'expense','Original']);
  const p=await invoke(db,'movement',movement(f,{category:c.category_id}));
  await db.query('set constraints all immediate');await db.query('set constraints all deferred');
  await db.query('reset role');
  for(const table of ['personal_operation_receipts','line_category_events']) {
    await rejected(db,`update public.${table} set created_at=created_at`,[],'23514','OPERATION_INTEGRITY_ERROR');
    await rejected(db,`delete from public.${table}`,[],'23514','OPERATION_INTEGRITY_ERROR');
  }
  await rejected(db,'update public.categories set name=$1 where id=$2',['Outro nome',c.category_id],'23514','OPERATION_INTEGRITY_ERROR');
  await db.query('savepoint forged');
  await db.query(`insert into public.personal_operation_receipts(space_id,operation,request_id,created_by,request_payload,entry_id,classification_id)
    select space_id,operation,$1,created_by,request_payload,entry_id,classification_id from public.personal_operation_receipts
    where operation='movement_post' and entry_id=$2`,[randomUUID(),p.entry_id]).then(
      ()=>assert.fail('Duplicar classificação deve ser recusado'),e=>assert.equal(e.code,'23505'));
  await db.query('rollback to savepoint forged');
  // Valid same-space category FK, but wrong category for this request.
  const clone=(await db.query("select * from public.personal_operation_receipts where operation='category_create' and space_id=$1",[f.space_id])).rows[0];
  await db.query('savepoint forged_payload');
  await db.query(`insert into public.personal_operation_receipts(space_id,operation,request_id,created_by,request_payload,category_id)
    values($1,'category_create',$2,$3,$4,$5)`,[f.space_id,randomUUID(),f.actor,{version:1,kind:'income',name:'Wrong'},clone.category_id]);
  await assert.rejects(db.query('set constraints all immediate'),{code:'23514',detail:'OPERATION_INTEGRITY_ERROR'});
  await db.query('rollback to savepoint forged_payload');
  for(const withWrongReceipt of [false,true]) {
    await db.query('savepoint forged_revision');
    const revision=(await db.query(`insert into public.line_category_events(space_id,line_id,revision,category_id,created_by,source,reason)
      select space_id,line_id,2,null,created_by,'reclassify','Motivo fictício' from public.line_category_events where id=$1 returning id`,
    [p.classification_id])).rows[0].id;
    if(withWrongReceipt) await db.query(`insert into public.personal_operation_receipts
      (space_id,operation,request_id,created_by,request_payload,entry_id,classification_id)
      values($1,'movement_classify',$2,$3,$4,$5,$6)`,[f.space_id,randomUUID(),f.actor,
      {version:1,entry_id:f.opening_entry_id,category_id:null,expected_revision:'1',reason:'Motivo fictício'},f.opening_entry_id,revision]);
    await assert.rejects(db.query('set constraints all immediate'),{code:'23514',detail:'OPERATION_INTEGRITY_ERROR'});
    await db.query('rollback to savepoint forged_revision');
  }
  const b=await fixture(db);const other=await invoke(db,'category',[randomUUID(),'expense','Outro espaço']);
  await db.query('reset role');
  await rejected(db,`insert into public.personal_operation_receipts(space_id,operation,request_id,created_by,request_payload,category_id)
    values($1,'category_create',$2,$3,$4,$5)`,[f.space_id,randomUUID(),f.actor,{version:1},other.category_id],'23503');
  await identity(db,b.actor);
});

async function waitForLock(db,label) {
  const deadline=Date.now()+5000;
  while(Date.now()<deadline) {
    if((await db.query("select 1 from pg_stat_activity where application_name=$1 and wait_event_type='Lock'",[label])).rowCount)return;
    await new Promise(resolve=>setTimeout(resolve,25));
  }
  assert.fail('A conexão concorrente precisa realmente aguardar um lock');
}

test('C1: concorrência real — replay, divergência, rollback e S0 direta nas duas ordens',async()=>{
  const [setup,a,b]=await Promise.all([connect(),connect(),connect()]);
  try {
    await setup.query('begin');const f=await fixture(setup);
    const cat=await invoke(setup,'category',[randomUUID(),'expense','Categoria concorrente fictícia']);
    await setup.query('commit');
    const tech=(await setup.query("select account_id from public.technical_accounts where space_id=$1 and purpose='general_expense'",[f.space_id])).rows[0].account_id;
    for(const mode of ['replay','divergent','different-category','rollback','direct-first','direct-rollback','wrapper-first']) {
      const args=movement(f),label=`c1-${randomUUID()}`;
      for(const db of [a,b]){await db.query('begin');await db.query("set local statement_timeout='15s'");await identity(db,f.actor);}
      await b.query("select set_config('application_name',$1,true)",[label]);
      const direct=db=>db.query('select public.post_financial_event($1,$2,$3,$4,$5,$6,$7,$8) as id',
        [f.space_id,'expense',tech,f.first_asset_account_id,args[4],args[5],args[6],`s1c:v1:movement_post:${args[0]}`]);
      const first=mode.startsWith('direct-')?await direct(a):await invoke(a,'movement',args);
      const other=[...args];if(mode==='divergent')other[6]='Outra descrição';
      if(mode==='different-category')other[7]=cat.category_id;
      const pending=(mode==='wrapper-first'?direct(b):invoke(b,'movement',other)).then(value=>({value}),error=>({error}));
      await waitForLock(setup,label);await a.query(mode.endsWith('rollback')?'rollback':'commit');
      const result=await pending;
      if(['direct-first','divergent','different-category'].includes(mode)) {
        assert.equal(result.error?.detail,mode==='direct-first'?'UNBOUND_IDEMPOTENCY_KEY':'IDEMPOTENCY_CONFLICT');await b.query('rollback');
      } else {
        if(result.error)throw result.error;
        if(mode==='replay') {assert.equal(result.value.entry_id,first.entry_id);assert.equal(result.value.replayed,true);}
        if(mode==='wrapper-first')assert.equal(result.value.rows[0].id,first.entry_id);
        await b.query('commit');
      }
      assert.equal((await setup.query('select count(*) from public.journal_entries where space_id=$1 and idempotency_key=$2',
        [f.space_id,`s1c:v1:movement_post:${args[0]}`])).rows[0].count,'1');
    }
  } finally {for(const db of [a,b])await db.query('rollback');await Promise.all([setup.end(),a.end(),b.end()]);}
});

test('C1: concorrência real — CAS, arquivo de categoria/conta e transferências opostas',async()=>{
  const [setup,a,b]=await Promise.all([connect(),connect(),connect()]);
  try {
    await setup.query('begin');const f=await fixture(setup);
    const cats=[];
    for(const name of ['Categoria A fictícia','Categoria B fictícia']) cats.push((await invoke(setup,'category',[randomUUID(),'expense',name])).category_id);
    const target=await invoke(setup,'movement',movement(f));
    const extra=await invoke(setup,'account',[randomUUID(),'Segunda conta fictícia','0',day]);
    await setup.query('commit');
    async function begin() {
      const label=`c1-${randomUUID()}`;
      for(const db of [a,b]){await db.query('begin');await db.query("set local statement_timeout='15s'");await identity(db,f.actor);}
      await b.query("select set_config('application_name',$1,true)",[label]);return label;
    }
    let label=await begin();
    await invoke(a,'classify',[randomUUID(),target.entry_id,cats[0],'1','A fictício']);
    let pending=invoke(b,'classify',[randomUUID(),target.entry_id,cats[1],'1','B fictício']).then(value=>({value}),error=>({error}));
    await waitForLock(setup,label);await a.query('commit');
    assert.equal((await pending).error?.detail,'CLASSIFICATION_CONFLICT');await b.query('rollback');
    // Archive wins. The waiting assignment must recheck archived_at after wait.
    label=await begin();await invoke(a,'archive',[randomUUID(),cats[0]]);
    pending=invoke(b,'movement',movement(f,{category:cats[0]})).then(value=>({value}),error=>({error}));
    await waitForLock(setup,label);await a.query('commit');
    assert.equal((await pending).error?.detail,'RESOURCE_NOT_AVAILABLE');await b.query('rollback');
    // Assignment wins; archive waits until both posting and receipt are committed.
    label=await begin();await invoke(a,'movement',movement(f,{category:cats[1]}));
    pending=invoke(b,'archive',[randomUUID(),cats[1]]).then(value=>({value}),error=>({error}));
    await waitForLock(setup,label);await a.query('commit');const archived=await pending;
    if(archived.error)throw archived.error;await b.query('commit');
    // Account archive wins, including S0's old direct CRUD path.
    label=await begin();await a.query('update public.accounts set archived_at=now() where id=$1',[extra.account_id]);
    pending=invoke(b,'movement',movement(f,{account:extra.account_id})).then(value=>({value}),error=>({error}));
    await waitForLock(setup,label);await a.query('commit');
    assert.equal((await pending).error?.detail,'RESOURCE_NOT_AVAILABLE');await b.query('rollback');
    await setup.query('begin');await identity(setup,f.actor);
    const third=await invoke(setup,'account',[randomUUID(),'Conta transferências fictícia','0',day]);await setup.query('commit');
    await begin();
    const results=await Promise.all([
      invoke(a,'movement',movement(f,{kind:'transfer',destination:third.account_id,amount:'1'})),
      invoke(b,'movement',movement(f,{kind:'transfer',account:third.account_id,destination:f.first_asset_account_id,amount:'1'})),
    ]);
    assert.notEqual(results[0].entry_id,results[1].entry_id);
    await a.query('commit');await b.query('commit');
    assert.equal((await setup.query('select sum(amount_minor)::text as sum from public.journal_lines where space_id=$1',[f.space_id])).rows[0].sum,'0');
  } finally {for(const db of [setup,a,b])await db.query('rollback');await Promise.all([setup.end(),a.end(),b.end()]);}
});

test('C1: falha diferida no COMMIT reverte conta, abertura e recibo, sem sobras',async()=>{
  const db=await connect();
  try {
    await db.query('begin');const f=await fixture(db);await db.query('commit');
    const counts=async()=> (await db.query(`select
      (select count(*) from public.accounts where space_id=$1) a,
      (select count(*) from public.journal_entries where space_id=$1) e,
      (select count(*) from public.journal_lines where space_id=$1) l,
      (select count(*) from public.personal_operation_receipts where space_id=$1) r`,[f.space_id])).rows[0];
    const before=await counts();await db.query('begin');
    await db.query(`create function private.c1_commit_failure() returns trigger language plpgsql set search_path='' as $$
      begin raise exception 'Injected deferred failure' using errcode='23514'; end $$`);
    await db.query(`create constraint trigger zz_c1_commit_failure after insert on public.personal_operation_receipts
      deferrable initially deferred for each row execute function private.c1_commit_failure()`);
    await identity(db,f.actor);
    const result=await invoke(db,'account',[randomUUID(),'Conta revertida no COMMIT','99',day]);assert.ok(result.entry_id);
    await assert.rejects(db.query('commit'),{code:'23514'});
    assert.deepEqual(await counts(),before);
  } finally {await db.query('rollback');await db.end();}
});

test('C1: concorrência real — pedidos de conta, catálogo, arquivo e reclassificação',async()=>{
  const [setup,a,b]=await Promise.all([connect(),connect(),connect()]);
  try {
    await setup.query('begin');const f=await fixture(setup);
    const cat=await invoke(setup,'category',[randomUUID(),'expense','Categoria para arquivo concorrente']);
    const replacement=await invoke(setup,'category',[randomUUID(),'expense','Categoria para CAS concorrente']);
    const posted=await invoke(setup,'movement',movement(f));await setup.query('commit');
    for(const [name,args] of [['account',[randomUUID(),'Conta concorrente fictícia','123',day]],
      ['category',[randomUUID(),'income','Categoria de receita concorrente']],['archive',[randomUUID(),cat.category_id]],
      ['classify',[randomUUID(),posted.entry_id,replacement.category_id,'1','Mesmo pedido concorrente']]]) {
      const label=`c1-${randomUUID()}`;
      for(const db of [a,b]){await db.query('begin');await identity(db,f.actor);await db.query("set local statement_timeout='15s'");}
      await b.query("select set_config('application_name',$1,true)",[label]);
      const first=await invoke(a,name,args);
      const pending=invoke(b,name,args).then(value=>({value}),error=>({error}));
      await waitForLock(setup,label);await a.query('commit');
      const result=await pending;if(result.error)throw result.error;
      assert.deepEqual(result.value,{...first,replayed:true});await b.query('commit');
    }
    for(const db of [a,b]){await db.query('begin');await identity(db,f.actor);await db.query("set local statement_timeout='15s'");}
    const label=`c1-${randomUUID()}`;await b.query("select set_config('application_name',$1,true)",[label]);
    await invoke(a,'category',[randomUUID(),'expense','Mesmo nome concorrente']);
    const pending=invoke(b,'category',[randomUUID(),'expense',' mesmo nome concorrente ']).then(value=>({value}),error=>({error}));
    await waitForLock(setup,label);await a.query('commit');assert.equal((await pending).error?.detail,'CATEGORY_EXISTS');await b.query('rollback');
  } finally {for(const db of [setup,a,b])await db.query('rollback');await Promise.all([setup.end(),a.end(),b.end()]);}
});
