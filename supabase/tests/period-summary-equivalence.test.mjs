import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';

// The immutable S1 SELECT is the differential reference, including all monetary
// filters. A generic prepared plan keeps this semantic reference independent of
// the already reproduced bad custom plan. Production calls keep their settings.
const source=readFileSync(new URL('../migrations/20261015051000_s1e_period_summary.sql',import.meta.url),'utf8');
let reference=source.slice(source.indexOf("  select jsonb_build_object('version',1"),source.indexOf('  return result;')).replace('into result','');
for(const [name,param] of Object.entries({sid:'$1::uuid',zone:'$2::text',today:'$3::date',first_day:'$4::date',last_day:'$5::date'}))reference=reference.replace(new RegExp('\\b'+name+'\\b','g'),()=>param);
async function identity(db,actor){await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor??'']);}
async function fixture(db,amount='100000'){
 await db.query('reset role');const actor=randomUUID();await db.query('insert into auth.users(id) values($1)',[actor]);await identity(db,actor);
 return {actor,...(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) v',[randomUUID(),'Equivalência fictícia','America/Sao_Paulo','Ativo fictício',amount,'2020-01-02'])).rows[0].v};
}
async function compare(db,from='2020-01-02',to='2020-01-02'){
 const current=(await db.query('select public.get_personal_period_summary($1,$2) v',[from,to])).rows[0].v;
 const previousMode=(await db.query('show plan_cache_mode')).rows[0].plan_cache_mode;
 await db.query("set local plan_cache_mode='force_generic_plan'");
 await db.query('prepare s3_summary_reference(uuid,text,date,date,date) as '+reference);
 // EXECUTE takes typed literals, never financial descriptions or credentials.
 const prior=(await db.query(`execute s3_summary_reference('${current.space_id}'::uuid,'${current.timezone}','${current.as_of}'::date,'${from}'::date,'${to}'::date)`)).rows[0].jsonb_build_object;
 await db.query('deallocate s3_summary_reference');await db.query("select set_config('plan_cache_mode',$1,true)",[previousMode]);
 assert.deepEqual(current,prior);
 // Independent integer oracle: read authorized lines and correction edges, then
 // classify sums without either SQL join shape. No float money or balance view.
 const lines=(await db.query('select l.amount_minor::text,l.account_id,e.id,e.kind,e.effective_on::text,a.kind account_kind from public.journal_lines l join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id join public.accounts a on a.space_id=l.space_id and a.id=l.account_id where l.space_id=$1',[current.space_id])).rows;
 const edges=(await db.query('select c.reversal_entry_id,e.kind from public.personal_corrections c join public.journal_entries e on e.space_id=c.space_id and e.id=c.original_entry_id where c.space_id=$1',[current.space_id])).rows;
 const original=new Map(edges.map(e=>[e.reversal_entry_id,e.kind]));let opening=0n,closing=0n,income=0n,expense=0n;
 for(const line of lines){const value=BigInt(line.amount_minor),inPeriod=line.effective_on>=from&&line.effective_on<=to;
  if(line.account_kind==='asset'){if(line.effective_on<from)opening+=value;if(line.effective_on<=to)closing+=value;}
  const nature=line.kind==='reversal'?original.get(line.id):line.kind;
  if(inPeriod&&nature==='income'&&line.account_kind==='income')income-=value;
  if(inPeriod&&nature==='expense'&&line.account_kind==='expense')expense+=value;
 }
 assert.equal(current.opening_balance_minor,String(opening));assert.equal(current.closing_balance_minor,String(closing));assert.equal(current.income_minor,String(income));assert.equal(current.expense_minor,String(expense));
 return current;
}
async function post(db,f,kind,amount='100',date='2020-01-02',destination=null){return (await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,null) v',[randomUUID(),kind,f.first_asset_account_id,destination,amount,date,'Movimento fictício'])).rows[0].v.entry_id;}
async function correct(db,entry,replacement=null){return (await db.query('select public.correct_personal_movement($1,$2,$3,$4) v',[randomUUID(),entry,'Correção fictícia de equivalência',replacement])).rows[0].v;}
function scenario(name,fn){test('Panorama equivalência: '+name,async()=>{const db=await connect();try{await db.query('begin');await db.query("set local statement_timeout='8s'");await fn(db);await db.query('set constraints all immediate');}finally{await db.query('rollback');await db.end();}});}

scenario('migration aditiva conserva assinatura, invoker, ACL e filtros originais',async db=>{
 const meta=(await db.query("select p.prosecdef,p.provolatile,p.pronargdefaults,pg_get_function_identity_arguments(p.oid) args,pg_get_function_result(p.oid) result,p.proconfig,has_function_privilege('anon',p.oid,'execute') anon,has_function_privilege('authenticated',p.oid,'execute') authenticated from pg_proc p where p.oid='public.get_personal_period_summary(date,date)'::regprocedure")).rows[0];
 assert.equal(meta.prosecdef,false);assert.equal(meta.provolatile,'s');assert.equal(meta.pronargdefaults,2);assert.equal(meta.args,'p_from date, p_to date');assert.equal(meta.result,'jsonb');assert.deepEqual(meta.proconfig,['search_path=""']);assert.equal(meta.anon,false);assert.equal(meta.authenticated,true);
 const migration=readFileSync(new URL('../migrations/20261026224642_s3_period_summary_correction_lookup.sql',import.meta.url),'utf8');
 const oldBody=source.slice(source.indexOf('declare ctx jsonb;'),source.indexOf('\n$$;',source.indexOf('declare ctx jsonb;'))).replace(/\r\n/g,'\n');
 const newBody=migration.slice(migration.indexOf('declare ctx jsonb;'),migration.indexOf('\n$$;',migration.indexOf('declare ctx jsonb;'))).replace(/\r\n/g,'\n');
 const originalJoin=`    left join public.personal_corrections pc on pc.space_id=e.space_id and pc.reversal_entry_id=e.id
    left join public.journal_entries original on original.space_id=pc.space_id and original.id=pc.original_entry_id`;
 const newJoin=`    left join lateral (
      select original.kind from public.personal_corrections pc
      join public.journal_entries original on original.space_id=pc.space_id and original.id=pc.original_entry_id
      where pc.space_id=e.space_id and pc.reversal_entry_id=e.id
      offset 0
    ) original on true`;
 assert.ok(oldBody.includes(originalJoin));assert.equal(newBody,oldBody.replace(originalJoin,newJoin));
});

scenario('vazio, abertura, 1/100/500, importados, centenas de correções, cadeias e cortes',async db=>{
 await fixture(db,'0');assert.equal((await compare(db)).closing_balance_minor,'0');
 const f=await fixture(db);assert.equal((await compare(db)).income_minor,'0');
 const manual=await post(db,f,'income','900001');assert.equal((await compare(db)).income_minor,'900001');
 let entries=[];
 for(const count of [99,400]){
  const offset=entries.length,data={version:1,account_id:f.first_asset_account_id,file_digest:(offset?'b':'a').repeat(64),source_digest:null,parser:'s3:1:csv',mapping:null,rows:Array.from({length:count},(_,i)=>({ordinal:i+1,decision:i%2?'income':'expense',date:'2020-01-03',amount_minor:String((i%2?1:-1)*(offset+i+1)),description:'Importado fictício',external_id:null,entry_id:null,category_id:null,reason:null,distinct:false}))};
  data.snapshot=(await db.query('select public.preview_personal_import($1) v',[data])).rows[0].v;
  const batch=(await db.query('select public.confirm_personal_import($1,$2) v',[randomUUID(),data])).rows[0].v;entries.push(...batch.rows.map(r=>r.entry_id));
  await compare(db,'2020-01-02','2020-01-03');
 }
 assert.equal(entries.length+1,500);
 for(const entry of entries.slice(0,200))await correct(db,entry);
 let current=manual;
 for(let n=0;n<3;n++){current=(await correct(db,current,{version:1,kind:'income',account_id:f.first_asset_account_id,destination_account_id:null,category_id:null,amount_minor:String(120+n),effective_on:'2020-01-04',description:'Substituto fictício'})).replacement_entry_id;await compare(db,'2020-01-02','2020-01-04');}
 for(const [from,to] of [['2020-01-01','2020-01-01'],['2020-01-02','2020-01-02'],['2020-01-03','2020-01-03'],['2020-01-04','2020-01-04'],['2020-01-01','2020-12-31']])await compare(db,from,to);
});

scenario('transferência e pagamento S2 corrigido/neutralizado não viram renda ou consumo novo',async db=>{
 const f=await fixture(db),destination=(await db.query('select public.create_personal_asset_account($1,$2,$3,$4) v',[randomUUID(),'Outro ativo fictício','0','2020-01-02'])).rows[0].v.account_id;
 const transfer=await post(db,f,'transfer','10000','2020-01-02',destination);assert.equal((await compare(db)).closing_balance_minor,'100000');await correct(db,transfer);await compare(db);
 const write=async(card,revision,action,data)=>(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) v',[randomUUID(),card,String(revision),action,data])).rows[0].v;
 const card=(await write(null,0,'create',{name:'Cartão fictício',closing_day:10,due_day:17})).card_id;
 await write(card,1,'purchase',{amount_minor:'30000',effective_on:'2020-01-02',description:'Compra fictícia'});
 const invoice=(await db.query("select public.get_personal_cards(p_as_of=>'2020-01-02',p_from=>'2020-01-02') v")).rows[0].v.cards[0].agenda.invoices[0].id;
 const body={amount_minor:'15000',effective_on:'2020-01-02',description:'Pagamento fictício',invoice_id:invoice,account_id:f.first_asset_account_id};
 const payment=await write(card,2,'payment',body);assert.equal((await compare(db)).closing_balance_minor,'85000');
 const substitute=await write(card,3,'correct',{transaction_id:payment.transaction_id,reason:'Substituir pagamento fictício',replacement:{kind:'payment',...body}});await compare(db);
 await write(card,4,'correct',{transaction_id:substitute.transaction_id,reason:'Neutralizar pagamento fictício',replacement:null});
 const result=await compare(db);assert.equal(result.closing_balance_minor,'100000');assert.equal(result.income_minor,'0');assert.equal(result.expense_minor,'0');
 await correct(db,f.opening_entry_id);const withoutOpening=await compare(db);assert.equal(withoutOpening.closing_balance_minor,'0');assert.equal(withoutOpening.income_minor,'0');assert.equal(withoutOpening.expense_minor,'0');
});

test('Panorama equivalência: RLS A/B/anon e leitura concorrente à correção com COMMIT',async()=>{
 const setup=await connect();let a,b,entry;try{await setup.query('begin');a=await fixture(setup);entry=await post(setup,a,'expense','123');b=await fixture(setup,'9000');await setup.query('commit');}finally{await setup.end();}
 const writer=await connect(),reader=await connect();try{
  await writer.query('begin');await identity(writer,a.actor);await correct(writer,entry);
  await reader.query('begin isolation level repeatable read');await reader.query("set local statement_timeout='8s'");await identity(reader,a.actor);assert.equal((await compare(reader)).expense_minor,'123');
  await writer.query('commit');assert.equal((await compare(reader)).expense_minor,'123');await reader.query('commit');
  await reader.query('begin');await identity(reader,a.actor);assert.equal((await compare(reader)).expense_minor,'0');
  await identity(reader,b.actor);const own=await compare(reader);assert.equal(own.space_id,b.space_id);assert.equal(own.closing_balance_minor,'9000');assert.equal(own.expense_minor,'0');
  await reader.query('savepoint anonymous');await reader.query('set local role anon');await assert.rejects(reader.query('select public.get_personal_period_summary()'),{code:'42501'});await reader.query('rollback to savepoint anonymous');await reader.query('commit');
 }finally{await writer.query('rollback');await reader.query('rollback');await writer.end();await reader.end();}
});
