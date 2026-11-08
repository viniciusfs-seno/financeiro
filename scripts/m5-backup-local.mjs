// No remote URL, host, image pull, SMTP or source-volume write accepted.
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,readdirSync,lstatSync} from 'node:fs';
import {resolve,relative,isAbsolute} from 'node:path';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {setTimeout as pollDelay} from 'node:timers/promises';
import {connect,container,validateLocalContainer} from './local-db.mjs';
import {sealBackup,openBackup} from './m5-backup-codec.mjs';

function docker(args,input){
 const r=spawnSync('docker',args,{input,maxBuffer:80*1024*1024,windowsHide:true});
 if(r.status!==0){
  // Only extract schema/role errors; never emit COPY rows or arbitrary stderr.
  const text=r.stderr?.toString()??'';
  const known=text.match(/(?:role|schema|extension|database) "[a-zA-Z0-9_]+" (?:already exists|does not exist)/)?.[0]
   ??text.match(/must be (?:superuser|owner)[^\r\n]*/)?.[0]
   ??(args.includes('psql')?text.match(/ERROR: {2}(?:permission denied|syntax error|unrecognized configuration parameter|cannot|invalid role|role)[^\r\n]*/)?.[0]:null)
   ??(args.includes('psql')?text.split(/\r?\n/).find(l=>l.trim())?.replace(/"[^"]*"|'[^']*'/g,'[redacted]').slice(0,180):null)
   ??(text.includes('permission denied')?'permission denied':'unclassified diagnostic withheld');
  throw Error('M5_LOCAL_DOCKER_STEP_FAILED: '+(args.includes('pg_restore')?'restore':args.includes('psql')?'role definitions':args.slice(0,2).join(' '))+' / '+known);
 }
 return r.stdout;
}
function localPath(path){
 const root=resolve('.supabase/m5-backups'),target=resolve(path),rel=relative(root,target);
 if(!rel||rel.startsWith('..')||isAbsolute(rel))throw Error('M5_BACKUP_PATH_DENIED');
 for(let p=target;p!==root;p=resolve(p,'..')){try{if(lstatSync(p).isSymbolicLink())throw Error('M5_BACKUP_SYMLINK_DENIED');}catch(e){if(e.code!=='ENOENT')throw e;}}
 return target;
}
async function evidence(db){
 const tables=(await db.query("select n.nspname,c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in ('public','private') order by 1,2")).rows;
 const hashes={};
 for(const t of tables){const name=t.nspname+'.'+t.relname;
  hashes[name]=(await db.query(`select md5(coalesce(string_agg(row_data,chr(10) order by row_data),'')) hash from (select to_jsonb(t)::text row_data from "${t.nspname}"."${t.relname}" t) x`)).rows[0].hash;
 }
 return {hashes,users:(await db.query('select id::text from auth.users order by id')).rows.map(r=>r.id),
  versions:(await db.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r=>r.version),
  journal:(await db.query('select account_id::text,sum(amount_minor)::text balance from public.journal_lines group by account_id order by account_id')).rows,
  dangling:(await db.query('select count(*)::int n from public.journal_lines l left join public.journal_entries e on (e.space_id,e.id)=(l.space_id,l.entry_id) where e.id is null')).rows[0].n};
}
async function capture(){
 const db=await connect();try{
  const real=(await db.query("select count(*)::int n from auth.users where email is not null and email !~ '^[A-Za-z0-9.+_-]+@example[.]invalid$'")).rows[0].n;
  if(real)throw Error('M5_BACKUP_REQUIRES_SYNTHETIC_IDENTITIES');
  const active=(await db.query("select count(*)::int n from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid() and state='active' and backend_type='client backend'")).rows[0].n;
  if(active)throw Error('M5_BACKUP_CONCURRENT_CLIENT');
  const details=JSON.parse(docker(['inspect',container]).toString())[0];validateLocalContainer(details);
  // Keep data and validation evidence at the same exported repeatable-read cut.
  await db.query('begin isolation level repeatable read read only');
  const snapshot=(await db.query('select pg_export_snapshot() snapshot')).rows[0].snapshot;
  const expected=await evidence(db);
  const dump=docker(['exec',container,'pg_dump','-U','postgres','-d','postgres','--format=custom',`--snapshot=${snapshot}`,
   '--exclude-table-data=auth.sessions','--exclude-table-data=auth.refresh_tokens','--exclude-table-data=auth.one_time_tokens']);
  const roles=docker(['exec',container,'pg_dumpall','-U','supabase_admin','--roles-only','--no-role-passwords']);
  await db.query('commit');
  const migrations=Object.fromEntries(readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).map(f=>[f,createHash('sha256').update(readFileSync('supabase/migrations/'+f)).digest('hex')]));
  const inventory={version:1,captured_at:new Date().toISOString(),image:details.Image,expected,migrations,
   sessions:'intentionally excluded: no session or refresh token may revive after restore',
   objects:'no application file uploads implemented; verify before beta',
   exclusions:'original import files not stored; provider config, keys, SMTP and external secrets require a separate inventory',
   rpo_rto:'engineering targets only; this local exercise is not an operational SLA'};
  const key=randomBytes(32),id=randomUUID(),dir=resolve('.supabase/m5-backups');mkdirSync(dir,{recursive:true});
  const keyPath=resolve(dir,id+'.key'),backupPath=resolve(dir,id+'.enc');
  writeFileSync(keyPath,key,{flag:'wx',mode:0o600});
  writeFileSync(backupPath,sealBackup({'database.dump':dump,'roles.sql':roles,'inventory.json':Buffer.from(JSON.stringify(inventory))},key),{flag:'wx',mode:0o600});
  console.log(JSON.stringify({backup:relative(process.cwd(),backupPath),key:relative(process.cwd(),keyPath),synthetic_only:true,
   source_volume_untouched:true,warning:'Local key custody only; Windows ACL and external key recovery still require audit'}));
 }finally{await db.query('rollback');await db.end();}
}
function cleanupRestore(name,label){
 const details=JSON.parse(docker(['inspect',name]).toString())[0];
 if(details.Name!=='/'+name||details.Config.Labels['financeiro.m5.restore']!==label||details.HostConfig.NetworkMode!=='none')throw Error('M5_RESTORE_CLEANUP_TARGET_MISMATCH');
 docker(['rm','-f',name]); // Only this freshly created, labelled, volume-free sandbox.
}
async function rehearse(path,keyPath){
 // Authenticate/decrypt before starting any restore process.
 const files=openBackup(readFileSync(localPath(path)),readFileSync(localPath(keyPath)));
 if(Object.keys(files).sort().join(',')!=='database.dump,inventory.json,roles.sql')throw Error('M5_BACKUP_INCOMPLETE');
 const inv=JSON.parse(files['inventory.json']);
 if(!/^sha256:[a-f0-9]{64}$/.test(inv.image))throw Error('M5_IMAGE_INVALID');
 const name='financeiro-m5-restore-'+randomUUID(),label=randomUUID(),start=Date.now();let created=false;
 try{
  docker(['run','-d','--pull=never','--name',name,'--label','financeiro.m5.restore='+label,'--network','none',
   '--user','postgres','--cap-drop','ALL','--security-opt','no-new-privileges','--tmpfs','/tmp:rw,mode=1777',
   '--entrypoint','sh',inv.image,'-c','initdb -D /tmp/m5data -U supabase_admin --auth=trust >/tmp/init.log 2>&1 && exec postgres -D /tmp/m5data -c listen_addresses= -c unix_socket_directories=/tmp']);created=true;
  let ready=false;const deadline=Date.now()+30000;
  while(Date.now()<deadline){const r=spawnSync('docker',['exec',name,'pg_isready','-h','/tmp','-U','supabase_admin'],{windowsHide:true});if(r.status===0){ready=true;break;}await pollDelay(100);}
  if(!ready)throw Error('M5_ISOLATED_RESTORE_NOT_READY');
  // PG17 preserves membership grantors. Execute those GRANTs as the original
  // platform grantor rather than rewriting their provenance or widening ACLs.
  const roles=files['roles.sql'].toString().replace(/^CREATE ROLE supabase_admin;\r?\n/m,'');
  // Preserve pg_dumpall's paired \restrict/\unrestrict in one psql session.
  docker(['exec','-i',name,'psql','-X','-v','ON_ERROR_STOP=1','-h','/tmp','-U','supabase_admin','-d','postgres'],Buffer.from(roles));
  docker(['exec','-i',name,'pg_restore','--exit-on-error','--clean','--if-exists','-h','/tmp','-U','supabase_admin','-d','postgres'],files['database.dump']);
  const query=sql=>JSON.parse(docker(['exec','-i',name,'psql','-X','-t','-A','-v','ON_ERROR_STOP=1','-h','/tmp','-U','supabase_admin','-d','postgres'],Buffer.from(sql)).toString().trim());
  const sessions=query('select count(*)::int from auth.sessions;');
  if(sessions!==0)throw Error('M5_RESTORE_REACTIVATED_SESSION');
  const versions=query('select json_agg(version order by version) from supabase_migrations.schema_migrations;');
  if(JSON.stringify(versions)!==JSON.stringify(inv.expected.versions))throw Error('M5_RESTORE_VERSION_MISMATCH');
  for(const [table,hash] of Object.entries(inv.expected.hashes)){
   if(!/^(public|private)\.[a-z][a-z0-9_]*$/.test(table))throw Error('M5_TABLE_INVALID');
   const [schema,relation]=table.split('.');
   const actual=query(`select to_json(md5(coalesce(string_agg(row_data,chr(10) order by row_data),''))) from (select to_jsonb(t)::text row_data from "${schema}"."${relation}" t) x;`);
   if(actual!==hash)throw Error('M5_RESTORE_DATA_MISMATCH');
  }
  const users=query('select json_agg(id::text order by id) from auth.users;');
  if(JSON.stringify(users)!==JSON.stringify(inv.expected.users))throw Error('M5_RESTORE_IDENTITY_MISMATCH');
  console.log(JSON.stringify({isolated_restore:'passed',elapsed_ms:Date.now()-start,migrations:versions.length,
   application_tables:Object.keys(inv.expected.hashes).length,revived_sessions:sessions,network:'none',published_ports:0,
   limitations:['local synthetic exercise','RLS/replay/erasure-reapplication exercise still required','no operational RPO/RTO claim','external objects and keys not provisioned']}));
 }finally{
  if(created)cleanupRestore(name,label);
 }
}
const [action,path,keyPath]=process.argv.slice(2);
try{if(action==='capture')await capture();else if(action==='rehearse'&&path&&keyPath)await rehearse(path,keyPath);else throw Error('Usage: m5-backup-local.mjs capture | rehearse <local.enc> <separate.key>');}
catch(e){console.error(e.message);process.exitCode=1;}
