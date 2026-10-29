import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';

async function run(fn){const db=await connect();try{await db.query("set statement_timeout='8s'");await db.query('begin');await fn(db);}finally{await db.query('rollback');await db.end();}}
async function rejects(db,sql,args,code='22023'){
  await db.query('savepoint invalid');
  try{await assert.rejects(db.query(sql,args),{code});}finally{await db.query('rollback to savepoint invalid');}
}
test('M1 contratos: centavos/revisões são texto canônico exato, nunca Number',()=>run(async db=>{
  for(const value of [0,1,-1,1.2,'01','+1','1e2','1.0','-1','900000000000001',null])
    await rejects(db,'select private.s4a_money($1,true)',[JSON.stringify(value)]);
  assert.equal((await db.query('select private.s4a_money($1,true)::text n',['"0"'])).rows[0].n,'0');
  assert.equal((await db.query('select private.s4a_money($1)::text n',['"900000000000000"'])).rows[0].n,'900000000000000');
  assert.equal((await db.query('select private.s4a_natural($1)::text n',['"9223372036854775807"'])).rows[0].n,'9223372036854775807');
  await rejects(db,'select private.s4a_natural($1)',['"9223372036854775808"']);
  await rejects(db,'select private.s4a_money($1)',['"0"']);
}));
test('M1 contratos: datas civis reais, K fechada, textos e UUIDs normalizados',()=>run(async db=>{
  for(const value of ['2026-02-29','2026-2-01','1899-12-31','10000-01-01','infinity',null])
    await rejects(db,'select private.s4a_date($1)',[JSON.stringify(value)]);
  assert.equal((await db.query('select private.s4a_date($1)::text d',['"2028-02-29"'])).rows[0].d,'2028-02-29');
  const key={series_id:randomUUID().toUpperCase(),segment_id:randomUUID(),ordinal:'0'};
  assert.deepEqual((await db.query('select private.s4a_key($1) k',[key])).rows[0].k,{...key,series_id:key.series_id.toLowerCase()});
  for(const bad of [{...key,space_id:randomUUID()},{...key,ordinal:0},{...key,series_id:'other'},{}])
    await rejects(db,'select private.s4a_key($1)',[bad]);
  assert.equal((await db.query('select private.s4a_text($1,2) t',['" 😀 "'])).rows[0].t,'😀');
}));
test('M1 contratos: V desconhecido/zero e D positivo permanecem distintos',()=>run(async db=>{
  assert.deepEqual((await db.query('select private.s4a_forecast($1) f',[{mode:'unknown',amount_minor:null}])).rows[0].f,{mode:'unknown',amount_minor:null});
  assert.deepEqual((await db.query('select private.s4a_forecast($1) f',[{mode:'fixed',amount_minor:'0'}])).rows[0].f,{mode:'fixed',amount_minor:'0'});
  for(const v of [{mode:'unknown',amount_minor:'0'},{mode:'fixed',amount_minor:null},{mode:'fixed',amount_minor:1},{mode:'estimated',amount_minor:'1',extra:true}])
    await rejects(db,'select private.s4a_forecast($1)',[v]);
  await rejects(db,'select private.s4a_forecast($1,true)',[{mode:'confirmed',amount_minor:'0'}]);
}));
test('M1 contratos: C14 rejeita direction/nature e C10 ordena sem duplicar origem',()=>run(async db=>{
  const key={series_id:randomUUID(),segment_id:randomUUID(),ordinal:'0'};
  for(const override of [{direction:'income'},{nature:'subscription'}])
    await rejects(db,"select private.s4a_arguments('C14',$1)",[{p_key:key,p_override:override,p_intent:null,p_reason:'Revisão'}]);
  const a={origin:{kind:'bank',entry_id:randomUUID(),account_id:randomUUID()},amount_minor:'40',expected_origin_revision:'0',replaces_allocation_id:null};
  const b={...a,origin:{...a.origin,entry_id:randomUUID()}};
  const args={p_key:key,p_allocations:[a,b],p_due_confirmation:null,p_override:{},p_accept_excess:false,p_reason:'Revisão'};
  const one=(await db.query("select private.s4a_arguments('C10',$1) a",[args])).rows[0].a;
  const two=(await db.query("select private.s4a_arguments('C10',$1) a",[{...args,p_allocations:[b,a]}])).rows[0].a;
  assert.deepEqual(one,two);
  await rejects(db,"select private.s4a_arguments('C10',$1)",[{...args,p_allocations:[a,a]}]);
  await rejects(db,"select private.s4a_arguments('C10',$1)",[{...args,space_id:randomUUID()}]);
}));
test('M1 contratos: normalizadores privados não concedem EXECUTE a clientes',()=>run(async db=>{
  const functions=(await db.query("select p.oid::regprocedure::text signature,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and left(p.proname,4)='s4a_'")).rows;
  assert.ok(functions.length>=10);
  for(const fn of functions){
    assert.ok(fn.proconfig.includes('search_path=""'));
    for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("select has_function_privilege($1,$2,'EXECUTE') ok",[role,fn.signature])).rows[0].ok,false);
  }
}));
