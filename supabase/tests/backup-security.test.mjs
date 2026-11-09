import test from 'node:test';
import assert from 'node:assert/strict';
import {connect} from '../../scripts/local-db.mjs';
import {securitySql} from '../../scripts/m5-backup-local.mjs';
test('M5 restore catalog detects extra schema grant and indirect role membership',async()=>{
 const db=await connect();try{
  const fingerprint=async()=>(await db.query(securitySql)).rows[0].hash;
  const before=await fingerprint();await db.query('begin');
  await db.query('grant usage on schema private to anon');assert.notEqual(await fingerprint(),before);
  await db.query('rollback');assert.equal(await fingerprint(),before);await db.query('begin');
  await db.query('grant authenticated to anon');assert.notEqual(await fingerprint(),before);
  await db.query('rollback');assert.equal(await fingerprint(),before);await db.query('begin');
  await db.query("alter role authenticator set pgrst.db_pre_request='public.unexpected_hook'");assert.notEqual(await fingerprint(),before,'pre-request role configuration is part of restored security');
 }finally{await db.query('rollback');await db.end();}
});
