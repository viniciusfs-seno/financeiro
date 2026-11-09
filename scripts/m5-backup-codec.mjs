import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from 'node:crypto';
const aad=Buffer.from('financeiro-m5-local-backup:v1');
export function sealBackup(files,key){
 if(!Buffer.isBuffer(key)||key.length!==32)throw Error('BACKUP_KEY_INVALID');
 const source=Object.entries(files);let total=0;
 // Double base64 (file data then encrypted JSON) expands bytes by ~16/9.
 // Bound before encoding so every successful seal fits openBackup's 100MiB.
 if(source.length>16)throw Error('BACKUP_RESOURCE_LIMIT');
 for(const [name,data] of source){
  if(name.length>128||!/^[a-z][a-z0-9.-]*$/.test(name)||!Buffer.isBuffer(data))throw Error('BACKUP_FILE_INVALID');
  total+=data.length;if(total>55*1024*1024)throw Error('BACKUP_RESOURCE_LIMIT');
 }
 const entries=source.map(([name,data])=>{
  return {name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),data:data.toString('base64')};
 });
 if(!entries.length)throw Error('BACKUP_EMPTY');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad);
 const ciphertext=Buffer.concat([cipher.update(JSON.stringify({version:1,files:entries}),'utf8'),cipher.final()]);
 const result=Buffer.from(JSON.stringify({format:'financeiro-m5-local-backup',version:1,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')}));
 if(result.length>100*1024*1024)throw Error('BACKUP_RESOURCE_LIMIT');
 return result;
}
export function openBackup(bytes,key){
 try{
  if(!Buffer.isBuffer(key)||key.length!==32||bytes.length>100*1024*1024)throw Error();
  const e=JSON.parse(bytes.toString('utf8'));
  if(e.format!=='financeiro-m5-local-backup'||e.version!==1)throw Error();
  const iv=Buffer.from(e.iv,'base64'),tag=Buffer.from(e.tag,'base64');if(iv.length!==12||tag.length!==16)throw Error();
  const decipher=createDecipheriv('aes-256-gcm',key,iv);decipher.setAAD(aad);decipher.setAuthTag(tag);
  const payload=JSON.parse(Buffer.concat([decipher.update(Buffer.from(e.ciphertext,'base64')),decipher.final()]).toString('utf8'));
  if(payload.version!==1||!Array.isArray(payload.files)||!payload.files.length)throw Error();
  const files={};
  for(const f of payload.files){
   if(typeof f.name!=='string'||! /^[a-z][a-z0-9.-]*$/.test(f.name)||Object.hasOwn(files,f.name))throw Error();
   const data=Buffer.from(f.data,'base64'),actual=createHash('sha256').update(data).digest();
   const expected=Buffer.from(f.sha256,'hex');
   if(data.length!==f.bytes||expected.length!==32||!timingSafeEqual(actual,expected))throw Error();
   files[f.name]=data;
  }
  return files;
 }catch{throw Error('BACKUP_INTEGRITY_FAILURE');}
}
