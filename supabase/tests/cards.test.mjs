import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect } from '../../scripts/local-db.mjs';

const rpc='select public.mutate_personal_card($1,$2,$3,$4,$5) as value';
const day='2020-01-02';
async function identity(db,actor) {
 await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor??'']);
}
async function fixture(db) {
 await db.query('reset role');const actor=randomUUID();await db.query('insert into auth.users(id) values($1)',[actor]);await identity(db,actor);
 const f=(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) as value',
  [randomUUID(),'Espaço fictício S2','America/Sao_Paulo','Conta fictícia S2','100000',day])).rows[0].value;
 return {...f,actor};
}
async function write(db,card,revision,action,data,request=randomUUID()) {
 return (await db.query(rpc,[request,card,String(revision),action,data])).rows[0].value;
}
async function create(db,f) {return write(db,null,0,'create',{name:'Cartão fictício',closing_day:10,due_day:17,preferred_account_id:f.first_asset_account_id});}
async function agenda(db,card,date=day) {
 await db.query('reset role');return (await db.query('select private.card_agenda($1,$2) as value',[card,date])).rows[0].value;
}
async function rejected(db,sql,args,code,detail) {
 await db.query('savepoint expected_failure');
 try {await assert.rejects(db.query(sql,args),e=>e.code===code&&(!detail||e.detail===detail),`Expected ${code}/${detail??''}`);}
 finally {await db.query('rollback to savepoint expected_failure');}
}
function scenario(name,fn) {test(`S2: ${name}`,async()=>{
 const db=await connect();try {await db.query('begin');const f=await fixture(db);await fn(db,f);await db.query('set constraints all immediate');}
 finally {await db.query('rollback');await db.end();}
});}

scenario('compra 600/3, pagamento parcial, corte e reconciliação do diário',async(db,f)=>{
 const c=await create(db,f);
 const p=await write(db,c.card_id,1,'purchase',{amount_minor:'60000',effective_on:day,description:'Compra fictícia',installment_count:3});
 assert.ok(p.transaction_id);
 const scheduled=await agenda(db,c.card_id);assert.equal(scheduled.net_liability_minor,'60000');
 assert.deepEqual(scheduled.invoices.map(i=>[i.due_on,i.remaining_minor]),[['2020-01-17','20000'],['2020-02-17','20000'],['2020-03-17','20000']]);
 await identity(db,f.actor);
 await write(db,c.card_id,2,'payment',{amount_minor:'15000',effective_on:day,description:'Pagamento fictício',account_id:f.first_asset_account_id,invoice_id:scheduled.invoices[0].id});
 assert.equal((await agenda(db,c.card_id)).invoices[0].remaining_minor,'5000');
 assert.equal((await agenda(db,c.card_id,'2020-01-01')).net_liability_minor,'0');
 await identity(db,f.actor);
 const b=(await db.query('select * from public.account_balances_as_of($1,$2)',[f.space_id,day])).rows;
 assert.equal(b.find(a=>a.kind==='asset').balance_minor,'85000');assert.equal(b.find(a=>a.kind==='expense').balance_minor,'60000');assert.equal(b.find(a=>a.kind==='liability').balance_minor,'45000');
});

scenario('replay integral, conflito, CAS e classificação opcional',async(db,f)=>{
 const request=randomUUID();const data={name:' Cartão fictício ',closing_day:31,due_day:31};
 const c=await write(db,null,0,'create',data,request);
 assert.equal((await write(db,null,0,'create',{...data,name:'Cartão fictício'},request)).replayed,true);
 await rejected(db,rpc,[request,null,'0','create',{...data,name:'Outro'}],'23505','IDEMPOTENCY_CONFLICT');
 await rejected(db,rpc,[randomUUID(),c.card_id,'0','purchase',{amount_minor:'10000',effective_on:day}],'55000','CARD_REVISION_CONFLICT');
 const cat=(await db.query('select public.create_personal_category($1,$2,$3) as value',[randomUUID(),'expense','Categoria cartão fictícia'])).rows[0].value;
 await rejected(db,rpc,[randomUUID(),c.card_id,'1','purchase',{amount_minor:'10000',effective_on:'9999-01-01'}],'22023','INVALID_INPUT');
 const p=await write(db,c.card_id,1,'purchase',{amount_minor:'10000',effective_on:'2020-01-30',installment_count:3,category_id:cat.category_id});
 const planned=await agenda(db,c.card_id,'2020-01-30');
 assert.deepEqual(planned.invoices.map(i=>[i.closes_on,i.remaining_minor]),[['2020-01-31','3334'],['2020-02-29','3333'],['2020-03-31','3333']]);
 await identity(db,f.actor);
 await write(db,c.card_id,2,'classify',{transaction_id:p.transaction_id,category_id:null,reason:'Remover categoria fictícia'});
});

scenario('estorno e correção preservam pagamento real e produzem crédito exato',async(db,f)=>{
 const c=await create(db,f);
 const p=await write(db,c.card_id,1,'purchase',{amount_minor:'30000',effective_on:day,description:'Compra fictícia'});
 const a=await agenda(db,c.card_id);await identity(db,f.actor);
 await write(db,c.card_id,2,'payment',{amount_minor:'15000',effective_on:day,account_id:f.first_asset_account_id,invoice_id:a.invoices[0].id});
 await write(db,c.card_id,3,'correct',{transaction_id:p.transaction_id,reason:'Corrigir valor digitado',replacement:{kind:'purchase',amount_minor:'10000',effective_on:day}});
 assert.equal((await agenda(db,c.card_id)).net_liability_minor,'-5000');
 await identity(db,f.actor);
 const b=(await db.query('select * from public.account_balances_as_of($1,$2)',[f.space_id,day])).rows;
 assert.equal(b.find(a=>a.kind==='asset').balance_minor,'85000');assert.equal(b.find(a=>a.kind==='expense').balance_minor,'10000');
});

scenario('RPC S0 isolada não pode comprometer passivo gerenciado',async(db,f)=>{
 const c=await create(db,f);await db.query('set constraints all immediate');await db.query('set constraints all deferred');
 await rejected(db,'insert into private.card_validation_cache(transaction_id,card_id,dirty_epoch,validated_epoch) values(pg_current_xact_id(),$1,1,1)',[c.card_id],'42501');
 await db.query("select set_config('financeiro.s2.validated','true',true)"); // Untrusted session state cannot authorize a skip.
 await db.query('savepoint bypass');
 const expense=(await db.query("select account_id from public.technical_accounts where purpose='general_expense'")).rows[0].account_id;
 const liability=(await db.query('select liability_account_id from public.credit_cards where id=$1',[c.card_id])).rows[0].liability_account_id;
 await db.query('select public.post_financial_event($1,$2,$3,$4,$5,$6,$7,$8)',[f.space_id,'card_purchase',expense,liability,'100',day,'Bypass fictício',randomUUID()]);
 await assert.rejects(db.query('set constraints all immediate'),e=>e.code==='23514'&&e.detail==='CARD_OPERATION_INTEGRITY_ERROR');
 await db.query('rollback to savepoint bypass');
});

scenario('estorno parcial após pagamento, crédito aplicado uma vez e corte independente',async(db,f)=>{
 const c=await create(db,f);
 const p=await write(db,c.card_id,1,'purchase',{amount_minor:'30000',effective_on:day});
 const a=await agenda(db,c.card_id);await identity(db,f.actor);
 await write(db,c.card_id,2,'payment',{amount_minor:'30000',effective_on:day,account_id:f.first_asset_account_id,invoice_id:a.invoices[0].id});
 const refund=await write(db,c.card_id,3,'refund',{amount_minor:'10000',effective_on:'2020-01-10',description:'Devolução fictícia',purchase_root_id:p.transaction_id});
 const credit=await agenda(db,c.card_id,'2020-01-10');assert.equal(credit.net_liability_minor,'-10000');
 assert.equal(credit.invoices[0].raw_minor,'0');assert.equal(credit.invoices[1].raw_minor,'-10000');
 assert.equal((await agenda(db,c.card_id,'2020-01-09')).net_liability_minor,'0');await identity(db,f.actor);
 await write(db,c.card_id,4,'purchase',{amount_minor:'12000',effective_on:'2020-02-10'});
 const applied=await agenda(db,c.card_id,'2020-02-10');assert.equal(applied.applications.length,1);assert.equal(applied.applications[0].amount_minor,'10000');
 assert.equal(applied.invoices.at(-1).remaining_minor,'2000');await identity(db,f.actor);
 await write(db,c.card_id,5,'correct',{transaction_id:refund.transaction_id,reason:'Corrigir crédito digitado',replacement:{kind:'refund',amount_minor:'5000',effective_on:'2020-01-10',description:'Crédito corrigido fictício',purchase_root_id:p.transaction_id}});
 const corrected=await agenda(db,c.card_id,'2020-02-10');assert.equal(corrected.applications[0].amount_minor,'5000');assert.equal(corrected.invoices.at(-1).remaining_minor,'7000');
});

scenario('pagamento substituto, dependência de estorno e rollback sem fatos parciais',async(db,f)=>{
 const c=await create(db,f);const p=await write(db,c.card_id,1,'purchase',{amount_minor:'30000',effective_on:day});
 const invoice=(await agenda(db,c.card_id)).invoices[0].id;await identity(db,f.actor);
 const body={amount_minor:'15000',effective_on:day,account_id:f.first_asset_account_id,invoice_id:invoice};
 const paid=await write(db,c.card_id,2,'payment',body);await write(db,c.card_id,3,'payment',body);
 await rejected(db,rpc,[randomUUID(),c.card_id,'4','correct',{transaction_id:paid.transaction_id,reason:'Exceder fatura fictícia',replacement:{kind:'payment',...body,amount_minor:'20000'}}],'22023','PAYMENT_EXCEEDS_OUTSTANDING');
 await write(db,c.card_id,4,'correct',{transaction_id:paid.transaction_id,reason:'Corrigir pagamento',replacement:{kind:'payment',...body,amount_minor:'10000'}});
 assert.equal((await agenda(db,c.card_id)).net_liability_minor,'5000');await identity(db,f.actor);
 await write(db,c.card_id,5,'refund',{amount_minor:'10000',effective_on:day,description:'Devolução fictícia',purchase_root_id:p.transaction_id});
 const before=(await db.query('select count(*) from public.card_transactions')).rows[0].count;
 await rejected(db,rpc,[randomUUID(),c.card_id,'6','correct',{transaction_id:p.transaction_id,reason:'Não pode anular estorno real',replacement:null}],'22023','REFUND_DEPENDENCY_CONFLICT');
 assert.equal((await db.query('select count(*) from public.card_transactions')).rows[0].count,before);
});

scenario('leituras exatas, total consumo/caixa, cursor vinculado e anonimato',async(db,f)=>{
 const c=await create(db,f);await write(db,c.card_id,1,'purchase',{amount_minor:'60000',effective_on:day,installment_count:3});
 const args=[day,'2020-01-31',c.card_id,null,1,'2020-01-01'];
 const read=(await db.query('select public.get_personal_cards($1,$2,$3,$4,$5,$6) as value',args)).rows[0].value;
 assert.equal(read.cash_minor,'100000');assert.equal(read.consumption_minor,'60000');assert.equal(read.card_obligations_minor,'20000');assert.equal(read.projected_cash_minor,'80000');
 assert.equal(read.cards[0].transactions.length,1);assert.equal(read.cards[0].next_cursor,null);
 const b=await fixture(db);
 assert.notEqual(b.space_id,f.space_id);
 assert.deepEqual((await db.query('select public.get_personal_cards() as value')).rows[0].value.cards,[]);
 for(const table of ['credit_cards','card_operations','card_settings','card_cycle_versions','card_invoices','card_transactions','card_items','card_classifications','card_credit_audits']) {
  assert.equal((await db.query(`select * from public.${table} where space_id=$1`,[f.space_id])).rowCount,0);
  await rejected(db,`insert into public.${table}(space_id) values($1)`,[b.space_id],'42501');
 }
 await rejected(db,rpc,[randomUUID(),c.card_id,'2','purchase',{amount_minor:'1',effective_on:day}],'22023','RESOURCE_NOT_AVAILABLE');
 await db.query('set local role anon');await db.query("select set_config('request.jwt.claim.sub','',true)");
 await rejected(db,'select public.get_personal_cards()',[],'42501');
 await rejected(db,rpc,[randomUUID(),null,'0','create',{name:'Não autorizado',closing_day:10,due_day:17}],'42501');
});

scenario('prévia usa o contrato real, valida guardas e não persiste nenhuma parte',async(db,f)=>{
 const c=await create(db,f);await db.query('set constraints all immediate');await db.query('set constraints all deferred');
 const request=randomUUID(),data={amount_minor:'10000',effective_on:day,installment_count:3};
 const before=(await db.query('select count(*) from public.card_operations')).rows[0].count;
 const preview=(await db.query('select public.preview_personal_card($1,$2,$3,$4,$5) as value',[request,c.card_id,'1','purchase',data])).rows[0].value;
 assert.equal(preview.before.card_consumption_minor,'0');
 assert.equal(preview.after.cards[0].agenda.net_liability_minor,'10000');
 assert.equal((await db.query('select count(*) from public.card_operations')).rows[0].count,before);
 assert.equal((await db.query('select count(*) from public.card_transactions')).rows[0].count,'0');
 assert.equal((await db.query('select count(*) from public.card_invoices')).rows[0].count,'0');
 const posted=await write(db,c.card_id,1,'purchase',data,request);assert.equal(posted.replayed,false);
});

scenario('guarda completa recusa partidas extras balanceadas após recibo já conferido',async(db,f)=>{
 const c=await create(db,f);const p=await write(db,c.card_id,1,'purchase',{amount_minor:'10000',effective_on:day});
 await db.query('set constraints all immediate');await db.query('set constraints all deferred');
 await db.query('savepoint bad_lines');await db.query('reset role');
 const entry=(await db.query('select entry_id from public.card_transactions where id=$1',[p.transaction_id])).rows[0].entry_id;
 const accounts=[randomUUID(),randomUUID()];
 for(const a of accounts) await db.query("insert into public.accounts(id,space_id,kind,name) values($1,$2,'asset','Extra fictícia')",[a,f.space_id]);
 for(let i=0;i<2;i++) await db.query('insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) values($1,$2,$3,$4)',[f.space_id,entry,accounts[i],i?'-1':'1']);
 await assert.rejects(db.query('set constraints all immediate'),e=>e.code==='23514'&&e.detail==='CARD_OPERATION_INTEGRITY_ERROR');
 await db.query('rollback to savepoint bad_lines');
});

test('S2: concorrência real serializa replay e recusa revisão desatualizada',async()=>{
 const setup=await connect(),one=await connect(),two=await connect();
 try {
  await setup.query('begin');const f=await fixture(setup);const c=await create(setup,f);
  const purchase=await write(setup,c.card_id,1,'purchase',{amount_minor:'30000',effective_on:day});
  const invoice=(await agenda(setup,c.card_id)).invoices[0].id;await setup.query('commit');
  await one.query('begin');await identity(one,f.actor);await two.query('begin');await identity(two,f.actor);
  await two.query("set local application_name='financeiro-s2-concurrency'");
  const request=randomUUID(),data={amount_minor:'15000',effective_on:day,account_id:f.first_asset_account_id,invoice_id:invoice};
  const first=await write(one,c.card_id,2,'payment',data,request);
  const pending=write(two,c.card_id,2,'payment',data,request);let waiting=false;
  for(let i=0;i<100;i++) {
   waiting=!!(await setup.query("select 1 from pg_stat_activity where application_name='financeiro-s2-concurrency' and wait_event_type='Lock'")).rowCount;
   if(waiting)break;await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.ok(waiting,'Segunda conexão realmente aguarda lock');await one.query('commit');
  const replay=await pending;assert.equal(replay.replayed,true);assert.equal(replay.transaction_id,first.transaction_id);await two.query('commit');
  await two.query('begin');await identity(two,f.actor);
  await rejected(two,rpc,[randomUUID(),c.card_id,'2','payment',data],'55000','CARD_REVISION_CONFLICT');
  await two.query('rollback');
  async function competing(revision,firstAction,firstData,secondAction,secondData) {
   await one.query('begin');await identity(one,f.actor);await two.query('begin');await identity(two,f.actor);
   await two.query("set local application_name='financeiro-s2-concurrency'");
   await write(one,c.card_id,revision,firstAction,firstData);
   // Different UUIDs must serialize on the card, not only on the request lock.
   const pending=write(two,c.card_id,revision,secondAction,secondData).then(value=>({value}),error=>({error}));
   let blocked=false;
   for(let i=0;i<100;i++) {
    blocked=!!(await setup.query("select 1 from pg_stat_activity where application_name='financeiro-s2-concurrency' and wait_event_type='Lock'")).rowCount;
    if(blocked)break;await new Promise(resolve=>setTimeout(resolve,50));
   }
   assert.ok(blocked,`${firstAction}/${secondAction}: pedidos distintos realmente aguardam lock do cartão`);
   await one.query('commit');const outcome=await pending;
   assert.equal(outcome.error?.code,'55000');assert.equal(outcome.error?.detail,'CARD_REVISION_CONFLICT');
   await two.query('rollback');
  }
  const refund={amount_minor:'3000',effective_on:day,description:'Devolução concorrente fictícia',purchase_root_id:purchase.transaction_id};
  await competing(3,'payment',{...data,amount_minor:'1000'},'payment',data);
  await competing(4,'refund',refund,'refund',{...refund,amount_minor:'4000'});
  const future=(await setup.query("select ((date_trunc('month',statement_timestamp() at time zone 'America/Sao_Paulo') + interval '2 months')::date+9)::text as day")).rows[0].day;
  await competing(5,'cycle',{closing_day:12,due_day:20,effective_from:future},'payment',{...data,amount_minor:'1000'});
  await competing(6,'correct',{transaction_id:first.transaction_id,reason:'Pagamento digitado errado fictício',replacement:null},'payment',{...data,amount_minor:'1000'});
  await setup.query('begin');await identity(setup,f.actor);
  assert.equal((await agenda(setup,c.card_id)).net_liability_minor,'26000');
  await setup.query('rollback');
 } finally {await Promise.allSettled([setup.query('rollback'),one.query('rollback'),two.query('rollback')]);await Promise.all([setup.end(),one.end(),two.end()]);}
});

scenario('mudança de ciclo preserva parcelas futuras e transição sem lacuna',async(db,f)=>{
 const c=await create(db,f);
 const today=(await db.query("select (statement_timestamp() at time zone 'America/Sao_Paulo')::date::text as day")).rows[0].day;
 await write(db,c.card_id,1,'purchase',{amount_minor:'10000',effective_on:today,installment_count:3});
 const prior=await agenda(db,c.card_id,today);await identity(db,f.actor);
 const boundary=prior.invoices[0].closes_on;
 await write(db,c.card_id,2,'cycle',{closing_day:5,due_day:12,effective_from:boundary});
 const preserved=await agenda(db,c.card_id,today);assert.deepEqual(preserved.invoices,prior.invoices);
 await db.query('reset role');
 const version=(await db.query('select id from public.card_cycle_versions where card_id=$1 order by effective_from desc limit 1',[c.card_id])).rows[0].id;
 const transition=(await db.query('select starts_on::text,closes_on::text,due_on::text from private.card_cycle($1,$2)',[version,boundary])).rows[0];
 assert.equal(transition.starts_on,boundary);
 assert.ok(transition.closes_on>transition.starts_on);assert.ok(transition.due_on>transition.closes_on);
 await identity(db,f.actor);
 await write(db,c.card_id,3,'settings',{name:'Cartão fictício arquivado',limit_minor:null,preferred_account_id:null,archived:true});
 await rejected(db,rpc,[randomUUID(),c.card_id,'4','purchase',{amount_minor:'1',effective_on:today}],'22023','RESOURCE_NOT_AVAILABLE');
});

scenario('agregados S2 além do inteiro seguro preservam consumo, dívida e projeção em texto',async(db,f)=>{
 const c=await create(db,f);let expected=0n;
 for(let i=0;i<12;i++) {
  const amount=i===11?1n:900000000000000n;
  await write(db,c.card_id,i+1,'purchase',{amount_minor:amount.toString(),effective_on:day});expected+=amount;
 }
 const read=(await db.query('select public.get_personal_cards($1,$2,$3,null,30,$4) as value',[day,'2020-01-31',c.card_id,'2020-01-01'])).rows[0].value;
 assert.equal(read.consumption_minor,expected.toString());assert.equal(read.card_obligations_minor,expected.toString());
 assert.equal(read.cards[0].agenda.net_liability_minor,expected.toString());assert.equal(read.projected_cash_minor,(100000n-expected).toString());
 assert.equal(read.cash_flow_minor,'0'); // Opening equity is not a cash receipt.
});

scenario('120 parcelas são positivas, exatas e confirmam com todas as guardas',async(db,f)=>{
 const c=await create(db,f);
 await write(db,c.card_id,1,'purchase',{amount_minor:'12001',effective_on:day,installment_count:120});
 const plan=await agenda(db,c.card_id);assert.equal(plan.invoices.length,120);
 assert.equal(plan.net_liability_minor,'12001');assert.equal(plan.invoices[0].remaining_minor,'101');
 assert.equal(plan.invoices.at(-1).remaining_minor,'100');
});

test('S2: guarda no COMMIT enxerga evidências de A mesmo após trocar JWT para B',async()=>{
 const db=await connect();
 try {
  await db.query('begin');const a=await fixture(db);const c=await create(db,a);
  await write(db,c.card_id,1,'purchase',{amount_minor:'10000',effective_on:day});
  const b=await fixture(db);await db.query('commit');
  await db.query('begin');await identity(db,b.actor);
  assert.deepEqual((await db.query('select public.get_personal_cards() as value')).rows[0].value.cards,[]);
  await identity(db,a.actor);
  assert.equal((await db.query('select public.get_personal_cards() as value')).rows[0].value.cards[0].agenda.net_liability_minor,'10000');
 } finally {await db.query('rollback');await db.end();}
});
