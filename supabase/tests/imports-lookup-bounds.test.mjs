import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';

const source=readFileSync(new URL('../migrations/20261024061811_s3_imports.sql',import.meta.url),'utf8');
const s1=readFileSync(new URL('../migrations/20261015030000_s1c_operation_model.sql',import.meta.url),'utf8');
const migration=readFileSync(new URL('../migrations/20261027130000_s3_import_lookup_bounds.sql',import.meta.url),'utf8');
function definition(text,name){return text.slice(text.indexOf('create function '+name+'(')).match(/^create function[\s\S]*?\$\$;/)[0];}
const oldCandidates=definition(source,'private.import_candidates'),oldGuard=definition(s1,'private.guard_classification');
const body=sql=>sql.match(/as \$\$([\s\S]*?)\$\$;/i)[1].replaceAll('\r\n','\n').trim();
const calls={candidate:'private.import_candidates(uuid,uuid,jsonb)',guard:'private.guard_classification()'};
function scenario(name,fn){test('S3 lookup: '+name,async()=>{const db=await connect();try{await db.query('begin');await db.query("set local statement_timeout='8s'");await fn(db);await db.query('set constraints all immediate');}finally{await db.query('rollback');await db.end();}});}
async function identity(db,actor){await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);}
async function fixture(db){await db.query('reset role');const actor=randomUUID();await db.query('insert into auth.users(id) values($1)',[actor]);await identity(db,actor);return {actor,...(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) v',[randomUUID(),'Lookup fictício','UTC','Ativo fictício','100000','2020-01-02'])).rows[0].v};}
async function restoreApproved(db){await db.query(oldCandidates.replace('create function','create or replace function'));await db.query(oldGuard.replace('create function','create or replace function'));}
async function metadata(db){return (await db.query('select oid::regprocedure::text signature,proowner,proacl,prosecdef,provolatile,prolang,prorettype,proconfig,proisstrict,proleakproof,proparallel from pg_proc where oid=any($1::regprocedure[]) order by oid',[Object.values(calls)])).rows;}

scenario('mesmas assinaturas, ACL, proprietário e guardas S1 aprovadas',async db=>{
 const current=await metadata(db);await restoreApproved(db);assert.deepEqual(await metadata(db),current);
 await db.query(migration);assert.deepEqual(await metadata(db),current);
 const expected=body(oldGuard).replace('    join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id','    join lateral (\n      select e.kind,e.id,e.space_id from public.journal_entries e where e.id=l.entry_id offset 0\n    ) e on e.space_id=l.space_id');
 assert.equal((await db.query('select prosrc from pg_proc where oid=$1::regprocedure',[calls.guard])).rows[0].prosrc.trim(),expected);
 for(const role of ['anon','authenticated'])for(const fn of Object.values(calls))assert.equal((await db.query("select has_function_privilege($1,$2::regprocedure,'execute') allowed",[role,fn])).rows[0].allowed,false);
});

for(const newline of ['LF','CRLF'])scenario('migration reconhece contratos originais '+newline,async db=>{
 const change=sql=>sql.replace('create function','create or replace function').replaceAll('\r\n','\n').replaceAll('\n',newline==='CRLF'?'\r\n':'\n');
 await db.query(change(oldCandidates));await db.query(change(oldGuard));await db.query(migration);
 assert.equal((await db.query('select prosrc from pg_proc where oid=$1::regprocedure',[calls.guard])).rows[0].prosrc.trim(),body(migration.slice(migration.indexOf('create or replace function private.guard_classification'))));
});

scenario('migration recusa contrato, segurança e permissões inesperados antes de mudar qualquer função',async db=>{
 for(const change of [
  ()=>db.query(oldCandidates.replace('create function','create or replace function').replace('limit 1001','limit 1000')),
  ()=>db.query(oldGuard.replace('create function','create or replace function').replace('a.kind=e.kind','true')),
  ()=>db.query('alter function private.guard_classification() security invoker'),
  ()=>db.query('alter function private.import_candidates(uuid,uuid,jsonb) volatile'),
  ()=>db.query('grant execute on function private.import_candidates(uuid,uuid,jsonb) to authenticated'),
 ]){
  await db.query('savepoint contract');await restoreApproved(db);await change();
  const before=(await db.query('select oid,prosrc,prosecdef,provolatile,proacl from pg_proc where oid=any($1::regprocedure[]) order by oid',[Object.values(calls)])).rows;
  await db.query('savepoint refused');await assert.rejects(db.query(migration),e=>e.code==='P0001'&&/Contrato/.test(e.message));await db.query('rollback to refused');
  assert.deepEqual((await db.query('select oid,prosrc,prosecdef,provolatile,proacl from pg_proc where oid=any($1::regprocedure[]) order by oid',[Object.values(calls)])).rows,before);
  await db.query('rollback to contract');
 }
});

scenario('candidatos antigos/novos idênticos: sinal, janela, abertura, transferência, revisão, claim e correção',async db=>{
 const f=await fixture(db),other=await fixture(db);await identity(db,f.actor);
 const account=(await db.query('select public.create_personal_asset_account($1,$2,$3,$4) v',[randomUUID(),'Segundo ativo fictício','0','2020-01-02'])).rows[0].v.account_id;
 const post=async(kind,amount,date='2020-01-02',destination=null)=>(await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,null) v',[randomUUID(),kind,f.first_asset_account_id,destination,amount,date,'Movimento fictício'])).rows[0].v;
 const income=await post('income','123','2020-01-03');await post('transfer','1000','2020-01-04',account);
 const row={ordinal:1,decision:'expense',date:'2020-01-02',amount_minor:'-5000',description:'Banco fictício',external_id:'FICTICIO-LOOKUP',entry_id:null,category_id:null,reason:null,distinct:false};
 const data={version:1,account_id:f.first_asset_account_id,file_digest:'a'.repeat(64),source_digest:'b'.repeat(64),parser:'s3:1:ofx:230',mapping:null,rows:[row]};
 data.snapshot=(await db.query('select public.preview_personal_import($1) v',[data])).rows[0].v;
 const imported=(await db.query('select public.confirm_personal_import($1,$2) v',[randomUUID(),data])).rows[0].v;
 const category=(await db.query('select public.create_personal_category($1,$2,$3) v',[randomUUID(),'expense','Categoria fictícia'])).rows[0].v.category_id;
 await db.query('select public.classify_personal_movement($1,$2,$3,$4,$5)',[randomUUID(),imported.rows[0].entry_id,category,'1','Revisão fictícia']);
 await db.query('reset role');await db.query(oldCandidates.replace('private.import_candidates','private.s3_lookup_reference'));
 const cases=[[],[{date:'2020-01-02',amount_minor:'100000'}],[{date:'2020-01-02',amount_minor:'-5000'}],[{date:'2020-01-03',amount_minor:'123'}],[{date:'2020-01-04',amount_minor:'-1000'}],[{date:'2020-01-07',amount_minor:'-1000'}],[{date:'2020-01-08',amount_minor:'-1000'}],[{date:'2020-01-04',amount_minor:'1000'}],Array.from({length:500},()=>({date:'2020-01-03',amount_minor:'123'}))];
 async function compare(){for(const rows of cases){const args=[f.space_id,f.first_asset_account_id,JSON.stringify(rows)];const old=(await db.query('select private.s3_lookup_reference($1,$2,$3) v',args)).rows[0].v;assert.deepEqual((await db.query('select private.import_candidates($1,$2,$3) v',args)).rows[0].v,old);}}
 await compare();const first=(await db.query('select private.import_candidates($1,$2,$3) v',[f.space_id,f.first_asset_account_id,JSON.stringify(cases[2])])).rows[0].v;assert.equal(first.length,1);assert.equal(first[0].category_revision,'2');assert.equal(first[0].claimed,true);
 assert.deepEqual((await db.query('select private.import_candidates($1,$2,$3) v',[f.space_id,other.first_asset_account_id,JSON.stringify(cases[1])])).rows[0].v,[]);
 assert.equal((await db.query('select private.import_candidates($1,$2,$3) v',[f.space_id,account,JSON.stringify(cases[7])])).rows[0].v.length,1);
 await identity(db,f.actor);const corrected=(await db.query('select public.correct_personal_movement($1,$2,$3,$4) v',[randomUUID(),imported.rows[0].entry_id,'Correção fictícia',{version:1,kind:'expense',account_id:f.first_asset_account_id,destination_account_id:null,category_id:category,amount_minor:'5000',effective_on:row.date,description:row.description}])).rows[0].v.replacement_entry_id;
 await db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),income.entry_id,'Neutralizar fictício']);await db.query('reset role');await compare();
 const now=(await db.query('select private.import_candidates($1,$2,$3) v',[f.space_id,f.first_asset_account_id,JSON.stringify(cases[2])])).rows[0].v;assert.equal(now.length,1);assert.equal(now[0].entry_id,corrected);assert.equal(now[0].claimed,false);
 assert.deepEqual((await db.query('select private.import_candidates($1,$2,$3) v',[f.space_id,f.first_asset_account_id,JSON.stringify(cases[3])])).rows[0].v,[]);
 assert.equal((await db.query('select sum(amount_minor)::text amount from public.journal_lines where space_id=$1',[f.space_id])).rows[0].amount,'0');
});

scenario('1001 candidatos não são ocultados; neutralização reduz a 1000, mantendo a recusa conservadora',async db=>{
 const f=await fixture(db);const income=(await db.query("select account_id from public.technical_accounts where space_id=$1 and purpose='general_income'",[f.space_id])).rows[0].account_id;
 const entries=(await db.query("select public.post_financial_event($1,'income',$2,$3,1,'2020-01-02','Movimento fictício repetido','lookup-'||n) id from generate_series(1,1001) n",[f.space_id,f.first_asset_account_id,income])).rows;
 const data={version:1,account_id:f.first_asset_account_id,file_digest:'c'.repeat(64),source_digest:null,parser:'s3:1:csv',mapping:null,rows:[{ordinal:1,decision:'income',date:'2020-01-02',amount_minor:'1',description:'Fictício',external_id:null,entry_id:null,category_id:null,reason:null,distinct:true}]};
 await db.query('savepoint candidate_limit');await assert.rejects(db.query('select public.preview_personal_import($1)',[data]),e=>e.code==='22023'&&e.detail==='IMPORT_CANDIDATE_LIMIT');await db.query('rollback to candidate_limit');
 await db.query('reset role');assert.equal((await db.query('select jsonb_array_length(private.import_candidates($1,$2,$3)) n',[f.space_id,f.first_asset_account_id,JSON.stringify(data.rows)])).rows[0].n,1001);
 await identity(db,f.actor);await db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),entries[0].id,'Neutralizar repetição fictícia']);
 const preview=(await db.query('select public.preview_personal_import($1) v',[data])).rows[0].v;assert.equal(preview.candidates.length,1000);assert.equal(preview.candidates.some(c=>c.entry_id===entries[0].id),false);
});
