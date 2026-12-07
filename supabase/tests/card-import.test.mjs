import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect } from '../../scripts/local-db.mjs';

const importSql='select public.import_personal_card_statement($1,$2,$3,$4) as value';
async function identity(db,actor) {
 await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor??'']);
}
async function person(db,name) {
 await db.query('reset role');const actor=randomUUID();await db.query('insert into auth.users(id) values($1)',[actor]);await identity(db,actor);
 const f=(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) as value',
  [randomUUID(),'Fatura '+name+' fictícia','America/Sao_Paulo','Conta fictícia','100000','2020-01-02'])).rows[0].value;
 const card=(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) as value',[randomUUID(),null,'0','create',
  {name:'Cartão fictício',closing_day:10,due_day:17,preferred_account_id:f.first_asset_account_id}])).rows[0].value.card_id;
 return {...f,actor,card};
}
const line=(key,kind,amount,day,description,extra={})=>({key,kind,amount_minor:amount,effective_on:day,description,...extra});
async function run(db,p,lines,confirm,account=p.first_asset_account_id) {
 await identity(db,p.actor);return (await db.query(importSql,[p.card,account,JSON.stringify(lines),confirm])).rows[0].value;
}
async function count(db,p) {await db.query('reset role');return Number((await db.query('select count(*) from public.card_operations where card_id=$1',[p.card])).rows[0].count);}
async function state(db,p) {
 await db.query('reset role');
 const liability=(await db.query('select private.card_agenda($1,$2) as value',[p.card,'2026-12-01'])).rows[0].value.net_liability_minor;
 const cash=(await db.query('select sum(amount_minor)::text as v from public.journal_lines where account_id=$1',[p.first_asset_account_id])).rows[0].v;
 return {liability,cash};
}
async function rejected(db,fn,code,detail) {
 await db.query('savepoint expected');
 try {await assert.rejects(fn(),e=>e.code===code&&(!detail||e.detail===detail),`Expected ${code}/${detail??''}`);}
 finally {await db.query('rollback to savepoint expected');}
}
function scenario(name,fn) {test(`Fatura: ${name}`,async()=>{
 const db=await connect();try {await db.query('begin');await fn(db);}finally {await db.query('rollback');await db.end();}
});}

const bill=[
 line('2026-10-02|10000|MERCADO|1','purchase','10000','2026-10-02','Mercado fictício'),
 line('2026-10-05|5000|LOJA - PARCELA 2/3|1','purchase','5000','2026-10-05','Loja - Parcela 2/3'),
 line('2026-10-06|2000|ESTORNO|1','refund','2000','2026-10-06','Estorno de "Mercado fictício"',{target:'Mercado fictício'}),
 line('2026-10-20|30000|PAGAMENTO RECEBIDO|1','payment','30000','2026-10-20','Pagamento recebido'),
];

scenario('prévia não grava; confirmação lança compras, estorno e pagamento com compras anteriores ao app',async db=>{
 const a=await person(db,'A');const before=await count(db,a);
 const preview=await run(db,a,bill,false);
 assert.deepEqual(preview.lines.map(l=>l.status),['new','new','new','new']);assert.equal(preview.posted,0);
 assert.equal(await count(db,a),before,'prévia não grava nada');
 const done=await run(db,a,bill,true);
 assert.deepEqual(done.lines.map(l=>l.status),['posted','posted','posted','posted']);assert.equal(done.posted,4);
 // 15000 bought - 2000 refunded = 13000 known; payment 30000 also covers 17000 from before the app.
 assert.deepEqual(await state(db,a),{liability:'0',cash:'70000'});
 await db.query('reset role');
 const prior=(await db.query(`select amount_minor::text from public.card_transactions where card_id=$1 and kind='purchase' and description like 'Compras anteriores ao app%'`,[a.card])).rows;
 assert.deepEqual(prior,[{amount_minor:'17000'}]);
 const after=await count(db,a);
 const again=await run(db,a,bill,true);
 assert.deepEqual(again.lines.map(l=>l.status),['already','already','already','already'],'reimportar não duplica');
 assert.equal(again.posted,0);assert.equal(await count(db,a),after);
 assert.deepEqual(await state(db,a),{liability:'0',cash:'70000'});
});

scenario('pagamento de fatura anterior ao app não quita o ciclo ainda aberto',async db=>{
 const a=await person(db,'A');
 // Closing day 10: on 15/10 the open invoice closes 10/11, so this payment is for a bill the app never saw.
 await run(db,a,[line('2026-10-12|8000|A|1','purchase','8000','2026-10-12','Compra A'),line('2026-10-20|3000|B|1','purchase','3000','2026-10-20','Compra B'),
  line('2026-10-15|5000|PAGAMENTO RECEBIDO|1','payment','5000','2026-10-15','Pagamento recebido')],true);
 await run(db,a,[line('2026-11-11|2000|C|1','purchase','2000','2026-11-11','Compra C'),
  line('2026-11-12|11000|PAGAMENTO RECEBIDO|1','payment','11000','2026-11-12','Pagamento recebido')],true);
 assert.equal((await state(db,a)).liability,'2000','só a compra do ciclo aberto continua devida');
 await db.query('reset role');
 const prior=(await db.query(`select amount_minor::text from public.card_transactions where card_id=$1 and description like 'Compras anteriores ao app%'`,[a.card])).rows;
 assert.deepEqual(prior,[{amount_minor:'5000'}]);
});

scenario('lançamento parecido pede confirmação; data futura, estorno sem compra e falta de conta ficam fora',async db=>{
 const a=await person(db,'A');
 await db.query('reset role');
 const rev=String((await db.query('select max(revision) r from public.card_operations where card_id=$1',[a.card])).rows[0].r);
 await identity(db,a.actor);
 await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5)',[randomUUID(),a.card,rev,'purchase',{amount_minor:'4590',effective_on:'2026-11-01',description:'Feito à mão'}]);
 const lines=[line('2026-11-02|4590|PADARIA|1','purchase','4590','2026-11-02','Padaria fictícia'),
  line('2099-01-01|100|FUTURA|1','purchase','100','2099-01-01','Futura fictícia'),
  line('2026-11-03|999|ESTORNO|1','refund','999','2026-11-03','Estorno de "Nada"',{target:'Nada'}),
  line('2026-11-04|500|PAGAMENTO RECEBIDO|1','payment','500','2026-11-04','Pagamento recebido')];
 const preview=await run(db,a,lines,false,null);
 assert.deepEqual(preview.lines.map(l=>l.status),['similar','future','unmatched','needs_account']);
 const done=await run(db,a,lines,true,null);assert.equal(done.posted,0);
 const accepted=await run(db,a,[{...lines[0],accept_similar:true}],true,null);
 assert.deepEqual(accepted.lines.map(l=>l.status),['posted']);
 assert.equal((await state(db,a)).liability,'9180');
});

scenario('outra pessoa, anônimo e linhas inválidas são recusados',async db=>{
 const a=await person(db,'A'),b=await person(db,'B');
 await identity(db,b.actor);
 await rejected(db,()=>db.query(importSql,[a.card,b.first_asset_account_id,JSON.stringify(bill),false]),'22023','RESOURCE_NOT_AVAILABLE');
 await db.query('reset role');await db.query('set local role anon');
 await rejected(db,()=>db.query(importSql,[a.card,null,JSON.stringify(bill),false]),'42501');
 for(const bad of [[],[{...bill[0],kind:'income'}],[{...bill[0],amount_minor:'0'}],[{...bill[0],extra:1}],[bill[0],bill[0]],[{...bill[2],target:''}]]){
  await identity(db,a.actor);
  await rejected(db,()=>db.query(importSql,[a.card,a.first_asset_account_id,JSON.stringify(bad),true]),'22023','INVALID_INPUT');
 }
 // B's account cannot receive A's card payment: the writer refuses and nothing is kept.
 await identity(db,a.actor);
 await rejected(db,()=>db.query(importSql,[a.card,b.first_asset_account_id,JSON.stringify([bill[3]]),true]),'22023','RESOURCE_NOT_AVAILABLE');
});
