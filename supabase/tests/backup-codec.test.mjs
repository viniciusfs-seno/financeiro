import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {sealBackup,openBackup} from '../../scripts/m5-backup-codec.mjs';
test('M5 encrypted backup preserves exact binary files without plaintext financial content',()=>{
 const key=randomBytes(32),files={'database.dump':Buffer.from('SYNTHETIC-PRIVATE-CONTENT'),'inventory.json':Buffer.from('{"migrations":56}')};
 const sealed=sealBackup(files,key);assert(!sealed.includes(Buffer.from('SYNTHETIC-PRIVATE-CONTENT')));assert.deepEqual(openBackup(sealed,key),files);
 assert.notDeepEqual(sealBackup(files,key),sealed,'fresh random nonce for each backup');
});
test('M5 wrong key, truncation, changed ciphertext/tag and invalid version reject before restore',()=>{
 const key=randomBytes(32),sealed=sealBackup({'database.dump':randomBytes(100)},key);
 assert.throws(()=>openBackup(sealed,randomBytes(32)),/BACKUP_INTEGRITY_FAILURE/);
 assert.throws(()=>openBackup(sealed.subarray(0,50),key),/BACKUP_INTEGRITY_FAILURE/);
 for(const field of ['tag','ciphertext']){const e=JSON.parse(sealed);const b=Buffer.from(e[field],'base64');b[0]^=1;e[field]=b.toString('base64');assert.throws(()=>openBackup(Buffer.from(JSON.stringify(e)),key),/BACKUP_INTEGRITY_FAILURE/);}
 const e=JSON.parse(sealed);e.version=2;assert.throws(()=>openBackup(Buffer.from(JSON.stringify(e)),key),/BACKUP_INTEGRITY_FAILURE/);
});
test('M5 backup only accepts safe logical names and strong key',()=>{
 assert.throws(()=>sealBackup({'../escape':Buffer.from('x')},randomBytes(32)));
 assert.throws(()=>sealBackup({'database.dump':Buffer.from('x')},randomBytes(16)));
 assert.throws(()=>sealBackup({},randomBytes(32)));
});
test('M5 capture refuses an oversized plaintext before returning an unrestorable encrypted package',()=>{
 assert.throws(()=>sealBackup({'database.dump':Buffer.alloc(58*1024*1024)},randomBytes(32)),/BACKUP_RESOURCE_LIMIT/);
 assert.throws(()=>sealBackup(Object.fromEntries(Array.from({length:17},(_,i)=>['file'+i,Buffer.alloc(0)])),randomBytes(32)),/BACKUP_RESOURCE_LIMIT/);
});
