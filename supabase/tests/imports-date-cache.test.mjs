import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';

const source=readFileSync(new URL('../migrations/20261015031000_s1c_personal_operations.sql',import.meta.url),'utf8');
const original=source.slice(source.indexOf('create function private.validate_operation_date')).match(/^create function[\s\S]*?\$\$;/)[0].replace('create function','create or replace function');
const optimization=readFileSync(new URL('../migrations/20261026010000_s3_date_validation_cache.sql',import.meta.url),'utf8');
const contract=optimization.match(/do \$contract\$[\s\S]*?end \$contract\$;/)[0];
for(const newline of ['LF','CRLF'])test(`S3 cache de data: contrato S1 original ${newline} é reconhecido sem depender de formatação pg_get_functiondef`,async()=>{
 const db=await connect();try{await db.query('begin');await db.query(original.replace(/\r?\n/g,newline==='LF'?'\n':'\r\n'));await db.query(contract);}finally{await db.query('rollback');await db.end();}
});
test('S3 cache de data: recusa definição, volatilidade ou permissões inesperadas antes de otimizar',async()=>{
 const db=await connect();try{
  await db.query('begin');
  for(const changed of [original.replace('p_date>','p_date>='),original.replace('plpgsql stable','plpgsql volatile'),original.replace('plpgsql stable','plpgsql stable security definer')]){
   await db.query('savepoint changed');await db.query(changed);await assert.rejects(db.query(contract),{code:'P0001'});await db.query('rollback to savepoint changed');
  }
 }finally{await db.query('rollback');await db.end();}
});

async function identity(db,actor){await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);}
async function fixture(db){await db.query('reset role');const actor=randomUUID();await db.query('insert into auth.users(id) values($1)',[actor]);await identity(db,actor);return {actor,...(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) v',[randomUUID(),'Prova fictícia','UTC','Conta fictícia','0','2020-01-02'])).rows[0].v};}
const data=(f,digest='a')=>({version:1,account_id:f.first_asset_account_id,file_digest:digest.repeat(64),source_digest:null,parser:'s3:1:csv',mapping:null,rows:[{ordinal:1,decision:'income',date:'2020-01-02',amount_minor:'1000',description:'Prova fictícia',distinct:true}]});
async function preview(db,d){return (await db.query('select public.preview_personal_import($1) v',[d])).rows[0].v;}
async function confirm(db,d){return (await db.query('select public.confirm_personal_import($1,$2) v',[randomUUID(),{...d,snapshot:await preview(db,d)}])).rows[0].v;}
async function rejected(db,call,code='42501'){await db.query('savepoint rejected');try{await assert.rejects(call,error=>error.code===code&&(code!=='22023'||error.detail==='INVALID_INPUT'));}finally{await db.query('rollback to savepoint rejected');}}

test('S3 cache de data: prévia não grava prova; API não forja cache; proprietário, fuso e dia sempre revalidados',async()=>{
 const db=await connect();try{
  await db.query('begin');const f=await fixture(db);await db.query('reset role');
  const before=(await db.query('select count(*) from private.import_date_validation_cache')).rows[0].count;
  await identity(db,f.actor);const d=data(f);await preview(db,d);await db.query('reset role');
  assert.equal((await db.query('select count(*) from private.import_date_validation_cache')).rows[0].count,before);
  assert.equal((await db.query("select relrowsecurity from pg_class where oid='private.import_date_validation_cache'::regclass")).rows[0].relrowsecurity,true);
  for(const role of ['anon','authenticated']){
   for(const privilege of ['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'])assert.equal((await db.query("select has_table_privilege($1,'private.import_date_validation_cache',$2) allowed",[role,privilege])).rows[0].allowed,false);
   for(const fn of ['private.prime_import_date_validation(uuid)','private.validate_operation_date(uuid,date)'])assert.equal((await db.query("select has_function_privilege($1,$2,'EXECUTE') allowed",[role,fn])).rows[0].allowed,false);
  }
  await identity(db,f.actor);
  await rejected(db,()=>db.query("insert into private.import_date_validation_cache values(pg_current_xact_id(),$1,'UTC')",[f.space_id]));
  await rejected(db,()=>db.query('select * from private.import_date_validation_cache'));
  await rejected(db,()=>db.query('select private.prime_import_date_validation($1)',[f.space_id]));
  await confirm(db,d);await db.query('reset role');
  assert.equal((await db.query('select count(*) from private.import_date_validation_cache where transaction_id=pg_current_xact_id() and space_id=$1',[f.space_id])).rows[0].count,'1');
  const tomorrow=(await db.query("select ((statement_timestamp() at time zone 'UTC')::date+1)::text as financial_day")).rows[0].financial_day;
  await identity(db,f.actor);await db.query("select set_config('financeiro.s3.valid_date','9999-12-31',true)");
  await rejected(db,()=>db.query('select public.post_personal_movement($1,$2,$3,null,$4,$5,$6,null)',[randomUUID(),'income',f.first_asset_account_id,'1',tomorrow,'Futuro fictício']),'22023');
  await db.query('reset role');await db.query("update public.financial_spaces set timezone='Etc/GMT+99' where id=$1",[f.space_id]);await identity(db,f.actor);
  await rejected(db,()=>db.query('select public.post_personal_movement($1,$2,$3,null,$4,$5,$6,null)',[randomUUID(),'income',f.first_asset_account_id,'1','2020-01-02','Fuso inválido fictício']),'22023');
  await db.query('reset role');await db.query("update public.financial_spaces set timezone='Pacific/Kiritimati' where id=$1",[f.space_id]);await identity(db,f.actor);
  await db.query('select public.post_personal_movement($1,$2,$3,null,$4,$5,$6,null)',[randomUUID(),'income',f.first_asset_account_id,'1','2020-01-02','Fuso novo válido fictício']);
  await db.query('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[randomUUID()]);
  await rejected(db,()=>db.query('select private.validate_operation_date($1,$2)',[f.space_id,'2020-01-02']),'22023');
 }finally{await db.query('rollback');await db.end();}
});

test('S3 cache de data: limpeza concorrente ignora locks e preserva prova de transação ativa',async()=>{
 const setup=await connect();let aFixture,bFixture;
 try{await setup.query('begin');aFixture=await fixture(setup);await confirm(setup,data(aFixture,'c'));bFixture=await fixture(setup);await setup.query('commit');}finally{await setup.end();}
 const a=await connect(),b=await connect();try{
  await a.query('begin');await identity(a,aFixture.actor);await confirm(a,data(aFixture,'d'));
  await a.query('reset role');const transaction=(await a.query('select pg_current_xact_id() id')).rows[0].id;
  // Match the Data API's existing ceiling; no timeout is increased.
  await b.query('begin');await b.query("set local statement_timeout='8s'");await identity(b,bFixture.actor);await confirm(b,data(bFixture));await b.query('commit');
  assert.equal((await a.query('select count(*) from private.import_date_validation_cache where transaction_id=$1',[transaction])).rows[0].count,'1');await a.query('commit');
  await b.query('begin');await identity(b,bFixture.actor);await confirm(b,data(bFixture,'e'));await b.query('reset role');
  assert.equal((await b.query('select count(*) from private.import_date_validation_cache where transaction_id=$1',[transaction])).rows[0].count,'0');await b.query('commit');
 }finally{await a.query('rollback');await b.query('rollback');await a.end();await b.end();}
});
