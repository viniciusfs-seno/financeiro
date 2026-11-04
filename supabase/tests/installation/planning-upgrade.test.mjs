// Run only after an explicitly protected local reset to M3 migration 50.
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {spawnSync} from 'node:child_process';import {readdirSync} from 'node:fs';
import {connect} from '../../../scripts/local-db.mjs';import {fixture,tx,bank} from '../helpers/recurrence.mjs';import {goalBody,planningPolicy,planningCommand,planningProjection} from '../helpers/planning.mjs';
test('M3 corrective upgrade preserves populated reserve decisions, receipts and ledger while refusing the old false completeness',async()=>{
 const db=await connect();try{assert.equal((await db.query('select count(*)::int n from supabase_migrations.schema_migrations')).rows[0].n,50);
  const f=await fixture(db);await tx(db,f.user,()=>db.query("select public.post_personal_movement($1,'income',$2,null,'100000','2020-01-01','Receita sintética de upgrade',null)",[randomUUID(),f.account]));
  const second=await tx(db,f.user,async()=>(await db.query("select public.create_personal_asset_account($1,'Conta adicional de upgrade','100000','2020-01-01') r",[randomUUID()])).rows[0].r);
  await planningPolicy(db,f,{accounts:[f.account,second.account_id],margin_minor:'0'});const goal=await planningCommand(db,f,'save_goal','goal',goalBody());await planningCommand(db,f,'reserve','reserve',{goal_id:goal.resource_id,account_id:f.account,amount_minor:'80000',coverage:[]});const expense=await bank(db,f,'50000');
  const orphanCost=await planningCommand(db,f,'assign_cost','cost',{project_id:null,origin:{kind:'bank',entry_id:expense.entry_id},active:true});
  const transfer=await tx(db,f.user,async()=>(await db.query("select public.post_personal_movement($1,'transfer',$2,$3,'10000','2020-01-02','Referência antiga sintética',null) r",[randomUUID(),f.account,second.account_id])).rows[0].r);
  const orphanProof=await planningCommand(db,f,'proof','proof',{goal_id:null,entry_id:transfer.entry_id,active:true});
  const before=await planningProjection(db,f);assert.equal(before.conservative.complete,true);assert.equal(before.conservative.budget_minor,'70000');
  const state=async()=>{const r=[];for(const table of ['planning_resources','planning_heads','planning_events','planning_receipts','journal_entries','journal_lines'])r.push((await db.query(`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]') data from public.${table} t where space_id=$1`,[f.space])).rows[0].data);return r;},original=await state();
  const result=spawnSync(process.execPath,['node_modules/supabase/dist/supabase.js','migration','up','--local','--yes'],{encoding:'utf8',env:{...process.env,SUPABASE_TELEMETRY_DISABLED:'1',DO_NOT_TRACK:'1'}});assert.equal(result.status,0,'Local additive upgrade must succeed; SQL output omitted');
  const expectedVersions=readdirSync(new URL('../../migrations/',import.meta.url)).filter(n=>/^\d{14}_.+\.sql$/.test(n)).map(n=>n.slice(0,14)).sort();assert.deepEqual((await db.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r=>r.version),expectedVersions);assert.deepEqual(await state(),original);
  const after=await planningProjection(db,f);assert.equal(after.base_minor,before.base_minor);assert.equal(after.conservative.minimum_minor,before.conservative.minimum_minor);assert.equal(after.conservative.complete,false);assert.equal(after.conservative.budget_minor,null);
  await planningCommand(db,f,'release_cost','cost',{...orphanCost.body,active:false},orphanCost.resource_id);await planningCommand(db,f,'release_proof','proof',{...orphanProof.body,active:false},orphanProof.resource_id);
  const project=await planningCommand(db,f,'save_project','project',{name:'Destino legítimo após upgrade',starts_on:after.base_on,ends_on:after.base_on,budget_minor:'100000',active:false});
  await planningCommand(db,f,'assign_cost','cost',{project_id:project.resource_id,origin:{kind:'bank',entry_id:expense.entry_id},active:true});await planningCommand(db,f,'proof','proof',{goal_id:goal.resource_id,entry_id:transfer.entry_id,active:true});
 }finally{await db.end();}
});
