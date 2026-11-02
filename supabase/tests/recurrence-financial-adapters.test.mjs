import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
const day='2020-01-02';
async function identity(db,user){await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);}
async function fixture(db){
 await db.query('reset role');const user=randomUUID();await db.query('insert into auth.users(id) values($1)',[user]);await identity(db,user);
 return {user,...(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) r',[randomUUID(),'Adaptador fictício','UTC','Conta fictícia','100000',day])).rows[0].r};
}
async function run(fn){const db=await connect();try{await db.query("set statement_timeout='8s'");await db.query('begin');await fn(db);}finally{await db.query('rollback');await db.end();}}
async function project(db,f,ref){await db.query('reset role');return(await db.query('select private.s4a_origin_projection($1,$2) r',[f.space_id,ref])).rows[0].r;}
test('M1 adaptador bancário: correção invalida original sem seguir substituto ou alterar dinheiro',()=>run(async db=>{
 const f=await fixture(db);
 const receipt=(await db.query('select public.post_personal_movement($1,$2,$3,null,$4,$5,$6,null) r',[randomUUID(),'expense',f.first_asset_account_id,'10000',day,'Despesa fictícia'])).rows[0].r;
 const ref={kind:'bank',entry_id:receipt.entry_id,account_id:f.first_asset_account_id};
 const initial=await project(db,f,ref);assert.equal(initial.amount_minor,'10000');assert.equal(initial.effective,true);
 const before=(await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space_id])).rows[0].n;
 const again=await project(db,f,ref);assert.deepEqual(again,initial);
 assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space_id])).rows[0].n,before);
 await identity(db,f.user);
 const corrected=(await db.query('select public.correct_personal_movement($1,$2,$3,$4) r',[randomUUID(),receipt.entry_id,'Correção fictícia',
  {version:1,kind:'expense',account_id:f.first_asset_account_id,destination_account_id:null,amount_minor:'8000',effective_on:day,description:'Substituto fictício',category_id:null}])).rows[0].r;
 const old=await project(db,f,ref);assert.equal(old.effective,false);assert.equal(old.amount_minor,'10000');
 assert.ok(old.descendants.some(d=>d.entry_id===corrected.replacement_entry_id&&d.amount_minor==='8000'&&d.effective));
 assert.notEqual(old.canonical_id,(await project(db,f,{...ref,entry_id:corrected.replacement_entry_id})).canonical_id);
}));
test('M1 adaptador cartão: refund real e correção de refund preservam bruto e raízes S2',()=>run(async db=>{
 const f=await fixture(db);
 const call=async(card,revision,action,data)=>{await identity(db,f.user);return(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),card,String(revision),action,data])).rows[0].r;};
 const card=await call(null,0,'create',{name:'Cartão fictício',closing_day:10,due_day:17});
 const buy=await call(card.card_id,1,'purchase',{amount_minor:'10000',effective_on:day});
 const refund=await call(card.card_id,2,'refund',{amount_minor:'2000',effective_on:day,description:'Devolução fictícia',purchase_root_id:buy.transaction_id});
 const ref={kind:'card_purchase',transaction_id:buy.transaction_id};
 let source=await project(db,f,ref);assert.equal(source.effective,true);assert.equal(source.amount_minor,'10000');
 assert.deepEqual(source.refunds.map(r=>[r.id,r.amount_minor,r.effective]),[[refund.transaction_id,'2000',true]]);
 await call(card.card_id,3,'correct',{transaction_id:refund.transaction_id,reason:'Correção fictícia',replacement:{kind:'refund',amount_minor:'1000',effective_on:day,description:'Devolução corrigida fictícia',purchase_root_id:buy.transaction_id}});
 source=await project(db,f,ref);
 assert.equal(source.amount_minor,'10000');assert.equal(source.effective,true);
 assert.equal(source.refunds.filter(r=>r.effective).reduce((sum,r)=>sum+BigInt(r.amount_minor),0n),1000n);
 assert.equal(source.refunds.find(r=>r.id===refund.transaction_id).effective,false);
}));
test('M1 adaptador: referência alheia é indisponível e arquivamento não neutraliza fato',()=>run(async db=>{
 const a=await fixture(db);
 const r=(await db.query('select public.post_personal_movement($1,$2,$3,null,$4,$5,$6,null) r',[randomUUID(),'income',a.first_asset_account_id,'100',day,'Receita fictícia'])).rows[0].r;
 const b=await fixture(db);await db.query('reset role');
 await db.query('savepoint foreign_id');
 await assert.rejects(db.query('select private.s4a_origin_projection($1,$2)',[b.space_id,{kind:'bank',entry_id:r.entry_id,account_id:a.first_asset_account_id}]),{code:'22023',message:'S4_RESOURCE_NOT_AVAILABLE'});
 await db.query('rollback to savepoint foreign_id');
 await db.query('update public.accounts set archived_at=now() where space_id=$1 and id=$2',[a.space_id,a.first_asset_account_id]);
 assert.equal((await project(db,a,{kind:'bank',entry_id:r.entry_id,account_id:a.first_asset_account_id})).effective,true);
 await identity(db,a.user);await db.query('reset role');
 assert.deepEqual((await db.query('select private.s4a_configuration($1,$2) r',[a.space_id,{payment:{medium:'bank',account_id:a.first_asset_account_id,card_id:null}}])).rows[0].r,{pending:true,reason:'RESOURCE_ARCHIVED'});
}));
