import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';

async function isolated(fn){const db=await connect();try{await db.query('begin');await fn(db);}finally{await db.query('rollback');await db.end();}}
test('M5 operator retention is revisioned, replayable, non-destructive and holds formal incidents',()=>isolated(async db=>{
 const id=randomUUID(),revision=(await db.query('select revision from private.m5_retention_settings')).rows[0].revision;
 const call=async(days=7)=>(await db.query('select private.m5_set_retention($1,$2,$3,12) r',[id,revision,days])).rows[0].r;
 assert.equal((await call()).replayed,false);assert.equal((await call()).replayed,true);
 assert.equal((await db.query('select private.m5_export_lifetime()=interval \'12 hours\' ok')).rows[0].ok,true);
 const plan=(await db.query('select private.m5_retention_plan() r')).rows[0].r;
 assert.equal(plan.destructive_execution_enabled,false);assert.equal(plan.legal_review_approved,false);
 assert.equal(plan.formal_incidents_never_follow_operational_log_window,true);
 await db.query('savepoint negative');await assert.rejects(call(8),{code:'PT409'});await db.query('rollback to negative');
 await assert.rejects(db.query('select private.m5_set_retention($1,$2,7,12)',[randomUUID(),revision]),{code:'PT409'});
}));
test('M5 incident history preserves every state and refuses destructive history mutation',()=>isolated(async db=>{
 const id=randomUUID(),request=randomUUID();
 const call=async(req,rev,state)=>(await db.query("select private.m5_record_incident($1,$2,$3,'high','BACKUP_FAILURE',$4) r",[req,id,rev,state])).rows[0].r;
 assert.equal((await call(request,0,'open')).revision,'1');assert.equal((await call(request,0,'open')).replayed,true);
 await call(randomUUID(),1,'contained');await call(randomUUID(),2,'recovery');await call(randomUUID(),3,'closed');
 assert.deepEqual((await db.query('select state from private.m5_incident_events where incident_id=$1 order by revision',[id])).rows.map(r=>r.state),['open','contained','recovery','closed']);
 assert.equal((await db.query('select preservation_hold from private.m5_incidents where id=$1',[id])).rows[0].preservation_hold,true);
 await db.query('savepoint immutable');await assert.rejects(db.query('delete from private.m5_incident_events where incident_id=$1',[id]),{code:'23514'});await db.query('rollback to immutable');
 await assert.rejects(call(randomUUID(),4,'closed'),{code:'22023'});
}));
test('M5 suspension cannot enable the pilot and operator functions have no client grants',()=>isolated(async db=>{
 const before=(await db.query('select enabled,revision from private.m5_pilot_control')).rows[0];
 const result=(await db.query('select private.m5_set_suspension($1,$2,true) r',[randomUUID(),before.revision])).rows[0].r;
 assert.equal(result.pilot_enabled,before.enabled);assert.equal(result.suspended,true);
 for(const role of ['anon','authenticated','service_role']){
  assert.equal((await db.query("select has_function_privilege($1,'private.m5_set_suspension(uuid,bigint,boolean)','EXECUTE') allowed",[role])).rows[0].allowed,false);
  assert.equal((await db.query("select has_table_privilege($1,'private.m5_incidents','SELECT,INSERT,UPDATE,DELETE') allowed",[role])).rows[0].allowed,false);
 }
}));
