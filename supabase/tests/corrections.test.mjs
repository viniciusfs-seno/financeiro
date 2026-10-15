import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect } from '../../scripts/local-db.mjs';

const day='2020-01-02';
async function identity(db,actor,role='authenticated'){await db.query(`set local role ${role}`);await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor??'']);}
async function fixture(db,amount='100000'){await db.query('reset role');const actor=randomUUID();await db.query('insert into auth.users(id) values($1)',[actor]);await identity(db,actor);
  return {actor,...(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) v',[randomUUID(),'Correção fictícia','UTC','Conta fictícia',amount,day])).rows[0].v};}
async function post(db,f,kind='expense',amount='3500',destination=null){return (await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8) v',[randomUUID(),kind,f.first_asset_account_id,destination,amount,day,'Registro fictício',null])).rows[0].v;}
async function correct(db,entry,replacement=null,request=randomUUID(),reason='Correção fictícia'){return (await db.query('select public.correct_personal_movement($1,$2,$3,$4) v',[request,entry,reason,replacement])).rows[0].v;}
const substitute=(f,kind='expense',amount='3000')=>({version:1,kind,account_id:f.first_asset_account_id,destination_account_id:null,amount_minor:amount,effective_on:day,description:'Substituto fictício',category_id:null});
async function balance(db,f,date=day){return (await db.query("select balance_minor::text v from public.account_balances_as_of($1,$2) where id=$3",[f.space_id,date,f.first_asset_account_id])).rows[0].v;}
async function rejected(db,fn,code,detail){await db.query('savepoint expected_failure');try{await assert.rejects(fn,e=>e.code===code&&(!detail||e.detail===detail));}finally{await db.query('rollback to savepoint expected_failure');}}
function scenario(name,fn){test(`S1-D: ${name}`,async()=>{const db=await connect();try{await db.query('begin');const f=await fixture(db);await fn(db,f);await db.query('set constraints all immediate');}finally{await db.query('rollback');await db.end();}});}

scenario('substituição exata e retroativa preserva original, recibo e classificação',async(db,f)=>{
  const original=await post(db,f);const before=(await db.query('select to_jsonb(e) v from public.journal_entries e where id=$1',[original.entry_id])).rows[0].v;
  const lines=(await db.query('select id,account_id,amount_minor::text from public.journal_lines where entry_id=$1 order by id',[original.entry_id])).rows;
  const request=randomUUID(),r=await correct(db,original.entry_id,substitute(f),request);
  assert.equal(await balance(db,f),'97000');assert.equal(await balance(db,f,'2020-01-01'),'0');
  assert.deepEqual((await db.query('select to_jsonb(e) v from public.journal_entries e where id=$1',[original.entry_id])).rows[0].v,before);
  assert.deepEqual((await db.query('select id,account_id,amount_minor::text from public.journal_lines where entry_id=$1 order by id',[original.entry_id])).rows,lines);
  const reversed=(await db.query('select account_id,amount_minor::text from public.journal_lines where entry_id=$1',[r.reversal_entry_id])).rows;
  for(const line of lines)assert.equal(BigInt(reversed.find(l=>l.account_id===line.account_id).amount_minor),-BigInt(line.amount_minor));
  assert.deepEqual(await correct(db,original.entry_id,substitute(f),request),{...r,replayed:true});
  const receipt=(await db.query('select public.get_personal_correction_receipt($1) v',[request])).rows[0].v;assert.equal(receipt.state,'found');
  const summary=(await db.query('select public.get_personal_period_summary($1,$2) v',[day,day])).rows[0].v;
  assert.equal(summary.expense_minor,'3000');assert.equal(summary.income_minor,'0');assert.equal(summary.closing_balance_minor,'97000');
  assert.equal((await db.query('select count(*) from public.line_category_events where line_id in(select id from public.journal_lines where entry_id=$1)',[r.replacement_entry_id])).rows[0].count,'1');
  await rejected(db,()=>correct(db,original.entry_id,null,request),'23505','IDEMPOTENCY_CONFLICT');
  await rejected(db,()=>correct(db,original.entry_id),'55000','ALREADY_CORRECTED');
  await rejected(db,()=>correct(db,r.reversal_entry_id),'22023','RESOURCE_NOT_AVAILABLE');
  const next=await correct(db,r.replacement_entry_id);assert.ok(next.reversal_entry_id);assert.equal(await balance(db,f),'100000');
  await db.query('update public.accounts set archived_at=now() where id=$1',[f.first_asset_account_id]);
  assert.equal((await correct(db,original.entry_id,substitute(f),request)).replayed,true);
});

scenario('cancelar receitas, transferências e aberturas não inventa renda ou dinheiro',async(db,f)=>{
  const income=await post(db,f,'income','20000');await correct(db,income.entry_id);assert.equal(await balance(db,f),'100000');
  const b=(await db.query('select public.create_personal_asset_account($1,$2,$3,$4) v',[randomUUID(),'Destino','0',day])).rows[0].v;
  const transfer=await post(db,f,'transfer','10000',b.account_id);await correct(db,transfer.entry_id);assert.equal(await balance(db,f),'100000');
  await correct(db,f.opening_entry_id,substitute(f,'opening','0'));assert.equal(await balance(db,f),'0');
  const archived=await post(db,f);
  await db.query('update public.accounts set archived_at=now() where id=$1',[f.first_asset_account_id]);
  await rejected(db,()=>correct(db,archived.entry_id,substitute(f)),'22023','RESOURCE_NOT_AVAILABLE');
  await correct(db,archived.entry_id);assert.equal(await balance(db,f),'0');
  const summary=(await db.query('select public.get_personal_period_summary($1,$2) v',[day,day])).rows[0].v;
  assert.equal(summary.income_minor,'0');assert.equal(summary.expense_minor,'0');
  assert.equal((await db.query('select public.get_personal_onboarding_context() v')).rows[0].v.opening_entry_id,f.opening_entry_id);
  assert.equal((await db.query("select count(*) from public.journal_lines where amount_minor=0")).rows[0].count,'0');
});

scenario('RLS, A/B/anon, formas inválidas e substituto alheio revertem tudo',async(db,a)=>{
  const original=await post(db,a);const b=await fixture(db);
  await rejected(db,()=>correct(db,original.entry_id),'22023','RESOURCE_NOT_AVAILABLE');
  assert.equal((await db.query('select count(*) from public.personal_corrections')).rows[0].count,'0');
  await identity(db,a.actor);
  const count=(await db.query('select count(*) from public.journal_entries')).rows[0].count;
  for(const replacement of [{...substitute(a),amount_minor:30},{...substitute(a),effective_on:'9999-01-01'},
    {...substitute(a),account_id:b.first_asset_account_id},{...substitute(a),category_id:randomUUID()}]){
    await rejected(db,()=>correct(db,original.entry_id,replacement),'22023');
    assert.equal((await db.query('select count(*) from public.journal_entries')).rows[0].count,count);
  }
  const r=await correct(db,original.entry_id);
  await identity(db,b.actor);assert.equal((await db.query('select count(*) from public.personal_corrections')).rows[0].count,'0');
  assert.equal((await db.query('select public.get_personal_correction_receipt($1) v',[r.request_id])).rows[0].v.state,'not_found');
  await identity(db,a.actor);
  for(const sql of ['insert into public.personal_corrections default values','update public.personal_corrections set reason=reason','delete from public.personal_corrections'])await rejected(db,()=>db.query(sql),'42501');
  await identity(db,null);await rejected(db,()=>correct(db,original.entry_id),'28000');
  await identity(db,null,'anon');await rejected(db,()=>correct(db,original.entry_id),'42501');
  await rejected(db,()=>db.query('select * from public.personal_corrections'),'42501');
  await rejected(db,()=>db.query('select public.get_personal_correction_receipt($1)',[r.request_id]),'42501');
  await rejected(db,()=>db.query('select public.get_personal_period_summary()'),'42501');
});

scenario('guards recusam compensação sem vínculo e adição posterior ao original corrigido',async(db,f)=>{
  const original=await post(db,f);await correct(db,original.entry_id);await db.query('set constraints all immediate');await db.query('set constraints all deferred');
  await db.query('reset role');await db.query('savepoint forged');
  const reversal=randomUUID();await db.query("insert into public.journal_entries(id,space_id,kind,effective_on,description,idempotency_key,request_fingerprint,created_by) values($1,$2,'reversal',$3,'Forjado',$4,'forged',$5)",[reversal,f.space_id,day,randomUUID(),f.actor]);
  await db.query('insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) select space_id,$1,account_id,-amount_minor from public.journal_lines where entry_id=$2',[reversal,original.entry_id]);
  await assert.rejects(db.query('set constraints all immediate'),{code:'23514',detail:'CORRECTION_INTEGRITY_ERROR'});await db.query('rollback to savepoint forged');
  await db.query('savepoint append');
  const others=(await db.query("select account_id from public.technical_accounts where space_id=$1 and purpose in('opening_equity','general_income')",[f.space_id])).rows;
  await db.query('insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) values($1,$2,$3,1),($1,$2,$4,-1)',[f.space_id,original.entry_id,others[0].account_id,others[1].account_id]);
  await assert.rejects(db.query('set constraints all immediate'),{code:'23514',detail:'CORRECTION_INTEGRITY_ERROR'});await db.query('rollback to savepoint append');
});

scenario('guarda do substituto rejeita linha extra independentemente do balanceamento S0',async(db,f)=>{
  const original=await post(db,f),r=await correct(db,original.entry_id,substitute(f));
  await db.query('set constraints all immediate');await db.query('set constraints all deferred');
  await db.query('reset role');
  const extra=(await db.query("insert into public.accounts(space_id,kind,name) values($1,'equity','Contrapartida fictícia extra') returning id",[f.space_id])).rows[0].id;
  const before=(await db.query('select id,account_id,amount_minor::text from public.journal_lines where entry_id=$1 order by id',[r.replacement_entry_id])).rows;
  for(const constraint of ['journal_lines_balance','correction_line_integrity']){
    await rejected(db,async()=>{
      await db.query('insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) values($1,$2,$3,-1)',[f.space_id,r.replacement_entry_id,extra]);
      await db.query(`set constraints ${constraint} immediate`);
    },'23514',constraint==='correction_line_integrity'?'CORRECTION_INTEGRITY_ERROR':undefined);
    assert.deepEqual((await db.query('select id,account_id,amount_minor::text from public.journal_lines where entry_id=$1 order by id',[r.replacement_entry_id])).rows,before);
  }
});

async function corruptReplacement(db,kind,wrong){
  // Privileged test-only BEFORE trigger, rolled back with its transaction.
  // Keeps count/amounts/balance intact while swapping one actual posting account.
  await db.query(`create function private.s1d_wrong_counter() returns trigger language plpgsql set search_path='' as $$
    begin
      if exists(select 1 from public.journal_entries e where e.space_id=new.space_id and e.id=new.entry_id
        and e.description='Substituto fictício' and e.kind=tg_argv[0])
        and ((tg_argv[0] in('expense','transfer') and new.amount_minor>0)
          or (tg_argv[0] in('opening','income') and new.amount_minor<0)) then
        new.account_id:=tg_argv[1]::uuid;
      end if;
      return new;
    end $$`);
  await db.query(`create trigger aa_s1d_wrong_counter before insert on public.journal_lines for each row execute function private.s1d_wrong_counter('${kind}','${wrong}')`);
}

scenario('contrapartidas e destino indevidos são recusados nas quatro naturezas',async(db,f)=>{
  for(const kind of ['opening','income','expense','transfer']){
    await db.query('savepoint wrong_counter');
    try{
      await db.query('reset role');
      const counterKind=kind==='opening'?'equity':kind==='transfer'?'asset':kind;
      const wrong=(await db.query('insert into public.accounts(space_id,kind,name) values($1,$2,$3) returning id',[f.space_id,counterKind,'Contrapartida fictícia indevida'])).rows[0].id;
      const target=(await db.query("insert into public.accounts(space_id,kind,name) values($1,'asset','Destino fictício correto') returning id",[f.space_id])).rows[0].id;
      await identity(db,f.actor);
      const original=kind==='opening'?f.opening_entry_id:(await post(db,f,kind,'3500',kind==='transfer'?target:null)).entry_id;
      await db.query('set constraints all immediate');await db.query('set constraints all deferred');
      await db.query('reset role');await corruptReplacement(db,kind,wrong);await identity(db,f.actor);
      const replacement={...substitute(f,kind),destination_account_id:kind==='transfer'?target:null};
      if(kind==='income'||kind==='expense'){
        // C1 already blocks a foreign technical posting when classifying the
        // replacement. Preserve that independent protection; disable no guards.
        await assert.rejects(correct(db,original,replacement),{code:'23514',detail:'NOT_APPLICABLE'});
        continue;
      }
      const result=await correct(db,original,replacement);
      const shape=(await db.query('select count(*)::text n,sum(amount_minor::numeric)::text total from public.journal_lines where entry_id=$1',[result.replacement_entry_id])).rows[0];
      assert.deepEqual(shape,{n:'2',total:'0'});
      await assert.rejects(db.query('set constraints correction_line_integrity immediate'),{code:'23514',detail:'CORRECTION_INTEGRITY_ERROR'});
    }finally{await db.query('rollback to savepoint wrong_counter');}
  }
});

test('S1-D: contrapartida indevida em abertura substituta reverte o COMMIT inteiro',async()=>{
  const db=await connect();try{
    await db.query('begin');const f=await fixture(db);await db.query('reset role');
    const wrong=(await db.query("insert into public.accounts(space_id,kind,name) values($1,'equity','Patrimônio fictício indevido') returning id",[f.space_id])).rows[0].id;
    await db.query('commit');
    const before=(await db.query('select id,account_id,amount_minor::text from public.journal_lines where space_id=$1 order by id',[f.space_id])).rows;
    await db.query('begin');await corruptReplacement(db,'opening',wrong);await identity(db,f.actor);
    const result=await correct(db,f.opening_entry_id,substitute(f,'opening'));
    assert.ok(result.replacement_entry_id);
    assert.equal((await db.query('select sum(amount_minor::numeric)::text total from public.journal_lines where entry_id=$1',[result.replacement_entry_id])).rows[0].total,'0');
    await assert.rejects(db.query('commit'),{code:'23514',detail:'CORRECTION_INTEGRITY_ERROR'});
    assert.deepEqual((await db.query('select id,account_id,amount_minor::text from public.journal_lines where space_id=$1 order by id',[f.space_id])).rows,before);
    assert.equal((await db.query('select count(*) n from public.personal_corrections where space_id=$1',[f.space_id])).rows[0].n,'0');
    assert.equal((await db.query('select count(*) n from public.journal_entries where space_id=$1 and id in($2,$3)',[f.space_id,result.reversal_entry_id,result.replacement_entry_id])).rows[0].n,'0');
    await db.query('begin');await identity(db,f.actor);assert.equal(await balance(db,f),'100000');
  }finally{await db.query('rollback');await db.end();}
});

test('S1-D: falha diferida no COMMIT não deixa compensação, substituto ou recibo',async()=>{
  const db=await connect();try{
    await db.query('begin');const f=await fixture(db);const original=await post(db,f);await db.query('commit');
    const count=async()=> (await db.query('select count(*) n from public.journal_entries where space_id=$1',[f.space_id])).rows[0].n;
    const before=await count();await db.query('begin');
    await db.query("create function private.s1d_commit_fail() returns trigger language plpgsql set search_path='' as $$ begin raise exception 'Synthetic COMMIT failure' using errcode='23514'; end $$");
    await db.query('create constraint trigger zz_s1d_commit_fail after insert on public.personal_corrections deferrable initially deferred for each row execute function private.s1d_commit_fail()');
    await identity(db,f.actor);const result=await correct(db,original.entry_id,substitute(f));assert.ok(result.replacement_entry_id);
    await assert.rejects(db.query('commit'),{code:'23514'});assert.equal(await count(),before);
    assert.equal((await db.query('select count(*) n from public.personal_corrections where space_id=$1',[f.space_id])).rows[0].n,'0');
  }finally{await db.query('rollback');await db.end();}
});

test('S1-E: agregados acima do inteiro seguro conservam centavos após correção',async()=>{
  const db=await connect();try{await db.query('begin');const f=await fixture(db,'900000000000000');
    for(let i=0;i<10;i++)await db.query('select public.create_personal_asset_account($1,$2,$3,$4)',[randomUUID(),`Ativo fictício ${i}`,'900000000000000',day]);
    const original=await post(db,f,'expense','1');await correct(db,original.entry_id,substitute(f,'expense','2'));
    const summary=(await db.query('select public.get_personal_period_summary($1,$2) v',[day,day])).rows[0].v;
    assert.equal(summary.closing_balance_minor,'9899999999999998');assert.equal(summary.expense_minor,'2');assert.equal(summary.income_minor,'0');
    await db.query('set constraints all immediate');
  }finally{await db.query('rollback');await db.end();}
});

scenario('falhas em inversão, substituto, classificação e recibo são atômicas',async(db,f)=>{
  const original=await post(db,f);
  for(const [table,condition] of [['journal_entries',"new.kind='reversal'"],['journal_lines','new.amount_minor<0'],['journal_lines','new.amount_minor>0'],
    ['journal_entries',"new.kind='expense'"],['line_category_events','true'],['personal_operation_receipts','true'],['personal_corrections','true']]){
    await identity(db,f.actor);
    const count=(await db.query('select count(*) from public.journal_entries where space_id=$1',[f.space_id])).rows[0].count;
    await db.query('reset role');await db.query('savepoint injected');
    await db.query("create function private.s1d_fail() returns trigger language plpgsql set search_path='' as $$ begin raise exception 'Synthetic failure' using errcode='23514'; end $$");
    await db.query(`create trigger zz_s1d_failure after insert on public.${table} for each row when(${condition}) execute function private.s1d_fail()`);
    await identity(db,f.actor);await rejected(db,()=>correct(db,original.entry_id,substitute(f)),'23514');
    assert.equal((await db.query('select count(*) from public.journal_entries where space_id=$1',[f.space_id])).rows[0].count,count);
    assert.equal((await db.query('select count(*) from public.personal_corrections')).rows[0].count,'0');
    await db.query('rollback to savepoint injected');
  }
});

test('S1-D: disputa real pelo original e replay não produzem duas compensações',async()=>{
  const [setup,a,b]=await Promise.all([connect(),connect(),connect()]);
  try{
    await setup.query('begin');const f=await fixture(setup);await setup.query('commit');
    for(const mode of ['replay','different-request','rollback']){
      await setup.query('begin');await identity(setup,f.actor);const original=await post(setup,f);await setup.query('commit');
      for(const db of [a,b]){await db.query('begin');await identity(db,f.actor);await db.query("set local statement_timeout='15s'");}
      const request=randomUUID();const first=await correct(a,original.entry_id,null,request);
      const label=`s1d-${randomUUID()}`;await b.query("select set_config('application_name',$1,true)",[label]);
      const pending=correct(b,original.entry_id,null,mode==='replay'?request:randomUUID()).then(value=>({value}),error=>({error}));
      let waiting=false;const deadline=Date.now()+5000;
      while(Date.now()<deadline){if((await setup.query("select 1 from pg_stat_activity where application_name=$1 and wait_event_type='Lock'",[label])).rowCount){waiting=true;break;}await new Promise(r=>setTimeout(r,25));}
      assert.ok(waiting);await a.query(mode==='rollback'?'rollback':'commit');const result=await pending;
      if(mode==='different-request'){assert.equal(result.error?.detail,'ALREADY_CORRECTED');await b.query('rollback');}
      else{if(result.error)throw result.error;if(mode==='replay')assert.equal(result.value.reversal_entry_id,first.reversal_entry_id);await b.query('commit');}
      assert.equal((await setup.query('select count(*) from public.personal_corrections where original_entry_id=$1',[original.entry_id])).rows[0].count,'1');
    }
  }finally{for(const db of [setup,a,b])await db.query('rollback');await Promise.all([setup.end(),a.end(),b.end()]);}
});
