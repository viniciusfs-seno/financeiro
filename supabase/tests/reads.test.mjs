import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect } from '../../scripts/local-db.mjs';

const day='2020-01-02';
async function identity(db,user,role='authenticated') {
  await db.query(`set local role ${role}`);
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user??'']);
}
async function fixture(db) {
  await db.query('reset role');const actor=randomUUID();await db.query('insert into auth.users(id) values($1)',[actor]);
  await identity(db,actor);
  return {actor,...(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) v',
    [randomUUID(),'Leituras fictícias','America/Sao_Paulo','Conta fictícia','100000',day])).rows[0].v};
}
async function list(db,overrides={}) {
  const p={from:day,to:'2020-01-31',kind:null,account:null,category:null,unclassified:false,search:null,limit:30,cursor:null,...overrides};
  if(typeof p.cursor==='string')p.cursor=JSON.stringify(p.cursor);
  return (await db.query('select public.list_personal_movements($1,$2,$3,$4,$5,$6,$7,$8,$9) v',Object.values(p))).rows[0].v;
}
async function post(db,f,description='Registro fictício',kind='expense') {
  return (await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8) v',
    [randomUUID(),kind,f.first_asset_account_id,null,'3500',day,description,null])).rows[0].v;
}
async function reject(db,fn,code='22023',detail) {
  await db.query('savepoint expected_failure');
  try { await assert.rejects(fn,e=>e.code===code&&(!detail||e.detail===detail)); }
  finally { await db.query('rollback to savepoint expected_failure'); }
}
function scenario(name,fn) { test(`S1 leituras: ${name}`,async()=>{
  const db=await connect();try{await db.query('begin');const f=await fixture(db);await fn(db,f);await db.query('set constraints all immediate');}
  finally{await db.query('rollback');await db.end();}
});}

scenario('páginas estáveis, filtro literal, corte e linhas exatas sem dupla contagem',async(db,f)=>{
  const ids=[f.opening_entry_id];for(let i=0;i<5;i++)ids.push((await post(db,f,i===0?'Literal 10%_ fictício':`Outro ${i}`)).entry_id);
  const seen=[];let cursor=null;
  do {const page=await list(db,{limit:2,cursor});assert.equal(page.space_id,f.space_id);seen.push(...page.items.map(i=>i.id));cursor=page.next_cursor;}while(cursor);
  assert.deepEqual(seen,[...ids].sort());assert.equal(new Set(seen).size,6);
  assert.equal((await list(db,{search:'%_'})).items.length,1);
  assert.equal((await list(db,{unclassified:true})).items.length,5);
  assert.equal((await list(db,{from:'2020-01-01',to:'2020-01-01'})).items.length,0);
  const detail=(await db.query('select public.get_personal_movement($1) v',[ids[1]])).rows[0].v;
  assert.equal(detail.item.amount_minor,'3500');assert.equal(detail.item.lines.reduce((sum,l)=>sum+BigInt(l.amount_minor),0n),0n);
  assert.equal(detail.item.lines.length,2);assert.equal(detail.item.revision,'1');assert.equal(detail.receipts[0].operation,'movement_post');
  const b=(await db.query('select public.create_personal_asset_account($1,$2,$3,$4) v',[randomUUID(),'Destino','0',day])).rows[0].v;
  const t=(await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8) v',
    [randomUUID(),'transfer',f.first_asset_account_id,b.account_id,'100',day,'Transferência',null])).rows[0].v;
  assert.equal((await list(db,{kind:'transfer'})).items.length,1);
  assert.equal((await list(db,{account:b.account_id})).items[0].id,t.entry_id);
});

scenario('cursor ligado aos filtros/espaço, formatos inválidos e limites',async(db,f)=>{
  await post(db,f);const page=await list(db,{limit:1});assert.ok(page.next_cursor);
  await reject(db,()=>list(db,{limit:1,kind:'expense',cursor:page.next_cursor}),'22023','INVALID_CURSOR');
  for(const overrides of [{limit:null},{limit:0},{limit:101},{unclassified:null},{from:'2021-01-01',to:day},{to:'9999-01-01'},{search:'x'.repeat(101)}])
    await reject(db,()=>list(db,overrides));
  for(const cursor of [{},{...page.next_cursor,id:null},{...page.next_cursor,date:'broken'},'cursor'])
    await reject(db,()=>list(db,{limit:1,cursor}),'22023','INVALID_CURSOR');
  await fixture(db);await reject(db,()=>list(db,{limit:1,cursor:page.next_cursor}),'22023','INVALID_CURSOR');
});

scenario('classificação atual, arquivo e trilha paginada não alteram valores',async(db,f)=>{
  const categories=[];
  for(const name of ['Categoria A','Categoria B'])categories.push((await db.query('select public.create_personal_category($1,$2,$3) v',[randomUUID(),'expense',name])).rows[0].v.category_id);
  const m=await post(db,f);
  for(let i=0;i<2;i++)await db.query('select public.classify_personal_movement($1,$2,$3,$4,$5)',[randomUUID(),m.entry_id,categories[i],String(i+1),'Motivo fictício']);
  await db.query('select public.archive_personal_category($1,$2)',[randomUUID(),categories[1]]);
  const item=(await list(db,{category:categories[1]})).items[0];assert.equal(item.revision,'3');assert.ok(item.category_archived_at);assert.equal(item.amount_minor,'3500');
  const first=(await db.query('select public.list_personal_classification_history($1,null,1) v',[m.entry_id])).rows[0].v;
  assert.equal(first.items[0].revision,'3');assert.equal(first.next_revision,'3');
  const next=(await db.query('select public.list_personal_classification_history($1,$2,30) v',[m.entry_id,first.next_revision])).rows[0].v;
  assert.deepEqual(next.items.map(i=>i.revision),['2','1']);
  const cats=(await db.query('select public.list_personal_categories(null,true,1,null) v')).rows[0].v;assert.ok(cats.next_cursor);
  assert.equal((await db.query('select public.list_personal_categories(null,true,1,$1) v',[cats.next_cursor])).rows[0].v.items.length,1);
  assert.equal((await db.query('select public.list_personal_categories(null,false,30,null) v')).rows[0].v.items.length,1);
});

scenario('A/B/anon, IDs alheios e views invoker',async(db,a)=>{
  const m=await post(db,a);const b=await fixture(db);
  assert.ok((await list(db)).items.every(i=>i.space_id===b.space_id));
  assert.ok((await db.query('select space_id from public.personal_movement_facts')).rows.every(i=>i.space_id===b.space_id));
  await reject(db,()=>db.query('select public.get_personal_movement($1)',[m.entry_id]),'22023','RESOURCE_NOT_AVAILABLE');
  await reject(db,()=>db.query('select public.list_personal_classification_history($1)',[m.entry_id]),'22023','RESOURCE_NOT_AVAILABLE');
  await reject(db,()=>list(db,{account:a.first_asset_account_id}),'22023','RESOURCE_NOT_AVAILABLE');
  await identity(db,null);await reject(db,()=>list(db),'28000');
  await identity(db,null,'anon');
  for(const sql of ['select public.list_personal_movements()','select public.get_personal_movement(null)','select public.list_personal_categories()',
    'select public.list_personal_classification_history(null)','select * from public.personal_movement_facts'])await reject(db,()=>db.query(sql),'42501');
});
