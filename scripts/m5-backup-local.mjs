// No remote URL, host, image pull, SMTP or source-volume write accepted.
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,readdirSync,lstatSync} from 'node:fs';
import {resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {setTimeout as pollDelay} from 'node:timers/promises';
import {connect,container,validateLocalContainer} from './local-db.mjs';
import {sealBackup,openBackup} from './m5-backup-codec.mjs';
const transientAuth=['sessions','refresh_tokens','one_time_tokens','mfa_amr_claims','mfa_challenges','flow_state','saml_relay_states','webauthn_challenges','oauth_authorizations'];
export const securitySql=`select md5(coalesce(string_agg(row_data,chr(10) order by row_data collate "C"),'')) hash from (
 select jsonb_build_object('kind','database','name',datname,'owner',pg_get_userbyid(datdba),'acl',array(select a::text from unnest(coalesce(datacl,acldefault('d',datdba))) a order by a::text collate "C"))::text row_data from pg_database where datname=current_database()
 union all
 select jsonb_build_object('kind','table','schema',n.nspname,'name',c.relname,'owner',pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'force',c.relforcerowsecurity,'acl',array(select a::text from unnest(coalesce(c.relacl,acldefault('r',c.relowner))) a order by a::text collate "C"))::text row_data
 from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in ('public','private')
 union all select jsonb_build_object('kind','policy','schema',schemaname,'table',tablename,'name',policyname,'roles',array(select r from unnest(roles) r order by r),'cmd',cmd,'qual',qual,'check',with_check)::text from pg_policies where schemaname in ('public','private')
 union all select jsonb_build_object('kind','function','name',p.oid::regprocedure::text,'owner',pg_get_userbyid(p.proowner),'acl',array(select a::text from unnest(coalesce(p.proacl,acldefault('f',p.proowner))) a order by a::text collate "C"),'config',p.proconfig,'definer',p.prosecdef,'definition',md5(pg_get_functiondef(p.oid)))::text
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.prokind in ('f','p')
 union all select jsonb_build_object('kind','constraint','schema',n.nspname,'table',r.relname,'name',c.conname,'definition',pg_get_constraintdef(c.oid,true),'validated',c.convalidated)::text
 from pg_constraint c join pg_class r on r.oid=c.conrelid join pg_namespace n on n.oid=r.relnamespace where n.nspname in ('public','private')
 union all select jsonb_build_object('kind','schema','name',nspname,'owner',pg_get_userbyid(nspowner),'acl',array(select a::text from unnest(coalesce(nspacl,acldefault('n',nspowner))) a order by a::text collate "C"))::text from pg_namespace where nspname in ('public','private')
 union all select jsonb_build_object('kind','role','name',rolname,'super',rolsuper,'inherit',rolinherit,'createrole',rolcreaterole,'createdb',rolcreatedb,'login',rolcanlogin,'replication',rolreplication,'bypassrls',rolbypassrls,'connections',rolconnlimit,'valid_until',rolvaliduntil,'config',array(select x from unnest(rolconfig) x order by x collate "C"))::text from pg_roles where rolname not like 'pg_%'
 union all select jsonb_build_object('kind','membership','name',pg_get_userbyid(member)||'->'||pg_get_userbyid(roleid)||'@'||pg_get_userbyid(grantor),'admin',admin_option,'inherit',inherit_option,'set',set_option)::text from pg_auth_members
 union all select jsonb_build_object('kind','trigger','schema',n.nspname,'table',r.relname,'name',t.tgname,'enabled',t.tgenabled,'definition',pg_get_triggerdef(t.oid,true))::text from pg_trigger t join pg_class r on r.oid=t.tgrelid join pg_namespace n on n.oid=r.relnamespace where not t.tgisinternal and n.nspname in ('public','private')
 ) security_records`;
const securityRecordsSql=securitySql.replace(/^select md5[\s\S]*? hash from \(/,'select jsonb_agg(row_data order by row_data) records from (');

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
 const tables=(await db.query("select n.nspname,c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and (n.nspname in ('public','private') or (n.nspname='auth' and c.relname<>all($1))) order by 1,2",[transientAuth])).rows;
 const hashes={};
 for(const t of tables){const name=t.nspname+'.'+t.relname;
  hashes[name]=(await db.query(`select md5(coalesce(string_agg(row_data,chr(10) order by row_data collate "C"),'')) hash from (select to_jsonb(t)::text row_data from "${t.nspname}"."${t.relname}" t) x`)).rows[0].hash;
 }
 return {hashes,security:(await db.query(securitySql)).rows[0].hash,security_records:(await db.query(securityRecordsSql)).rows[0].records,
  replay:(await db.query("select jsonb_build_object('actor_id',r.created_by,'request_id',r.request_id,'payload',r.request_payload,'result',private.operation_result(r,true)) p from public.personal_operation_receipts r where operation='movement_post' order by created_at,request_id limit 1")).rows[0]?.p??null,
  probe:(await db.query('select id::text space_id,owner_user_id::text user_id from public.financial_spaces order by id limit 1')).rows[0]??null,
  users:(await db.query('select id::text from auth.users order by id')).rows.map(r=>r.id),
  versions:(await db.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r=>r.version),
  journal:(await db.query('select account_id::text,sum(amount_minor)::text balance from public.journal_lines group by account_id order by account_id')).rows,
  dangling:(await db.query('select count(*)::int n from public.journal_lines l left join public.journal_entries e on (e.space_id,e.id)=(l.space_id,l.entry_id) where e.id is null')).rows[0].n};
}
export async function capture(){
 const db=await connect();try{
  const real=(await db.query("select count(*)::int n from auth.users where email is not null and email !~ '^[A-Za-z0-9.+_-]+@example[.]invalid$'")).rows[0].n;
  if(real)throw Error('M5_BACKUP_REQUIRES_SYNTHETIC_IDENTITIES');
  const active=(await db.query("select count(*)::int n from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid() and state='active' and backend_type='client backend'")).rows[0].n;
  if(active)throw Error('M5_BACKUP_CONCURRENT_CLIENT');
  const details=JSON.parse(docker(['inspect',container]).toString())[0];validateLocalContainer(details);
  // Keep data and validation evidence at the same exported repeatable-read cut.
  await db.query('begin isolation level repeatable read read only');
  await db.query("set local search_path=''");
  await db.query("set local TimeZone='UTC'");
  const snapshot=(await db.query('select pg_export_snapshot() snapshot')).rows[0].snapshot;
  const sessionDependents=(await db.query("with recursive d(oid) as (select 'auth.sessions'::regclass::oid union select c.conrelid from pg_constraint c join d on d.oid=c.confrelid where c.contype='f') select c.relname from d join pg_class c on c.oid=d.oid join pg_namespace n on n.oid=c.relnamespace where n.nspname='auth'")).rows.map(r=>r.relname);
  if(sessionDependents.some(name=>!transientAuth.includes(name)))throw Error('M5_UNCLASSIFIED_SESSION_DEPENDENCY');
  const expected=await evidence(db);
  const dump=docker(['exec',container,'pg_dump','-U','postgres','-d','postgres','--format=custom','--create',`--snapshot=${snapshot}`,
   ...transientAuth.map(name=>'--exclude-table-data=auth.'+name)]);
  const roles=docker(['exec',container,'pg_dumpall','-U','supabase_admin','--roles-only','--no-role-passwords']);
  await db.query('commit');
  const migrations=Object.fromEntries(readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).map(f=>[f,createHash('sha256').update(readFileSync('supabase/migrations/'+f)).digest('hex')]));
   const locale=(await db.query("select datcollate,datctype from pg_database where datname=current_database()")).rows[0];
   const inventory={version:3,captured_at:new Date().toISOString(),image:details.Image,locale,expected,migrations,
   sessions:'intentionally excluded: no session or refresh token may revive after restore',transient_auth:transientAuth,
   objects:'no application file uploads implemented; verify before beta',
   exclusions:'original import files not stored; provider config, keys, SMTP and external secrets require a separate inventory',
   rpo_rto:'engineering targets only; this local exercise is not an operational SLA'};
  const key=randomBytes(32),id=randomUUID(),dir=resolve('.supabase/m5-backups');mkdirSync(dir,{recursive:true});
  const keyPath=resolve(dir,id+'.key'),backupPath=resolve(dir,id+'.enc');
  const sealed=sealBackup({'database.dump':dump,'roles.sql':roles,'inventory.json':Buffer.from(JSON.stringify(inventory))},key);
  writeFileSync(keyPath,key,{flag:'wx',mode:0o600});
  writeFileSync(backupPath,sealed,{flag:'wx',mode:0o600});
  return {backup:relative(process.cwd(),backupPath),key:relative(process.cwd(),keyPath),synthetic_only:true,
   source_volume_untouched:true,warning:'Local key custody only; Windows ACL and external key recovery still require audit'};
 }finally{await db.query('rollback');await db.end();}
}
function cleanupRestore(name,label){
 const details=JSON.parse(docker(['inspect',name]).toString())[0];
 if(details.Name!=='/'+name||details.Config.Labels['financeiro.m5.restore']!==label||details.HostConfig.NetworkMode!=='none')throw Error('M5_RESTORE_CLEANUP_TARGET_MISMATCH');
 docker(['rm','-f',name]); // Only this freshly created, labelled, volume-free sandbox.
}
export async function recoveryOverlay(path,keyPath){
 const backup=readFileSync(localPath(path)),key=readFileSync(localPath(keyPath));openBackup(backup,key);
 const db=await connect();try{
  await db.query('begin isolation level repeatable read read only');
  if((await db.query("select exists(select 1 from private.m5_participants where state='revoked' and revoked_at is null) bad")).rows[0].bad)throw Error('M5_INCOMPLETE_REVOCATION_JOURNAL');
  const participants=(await db.query("select user_id::text,revision::text,revoked_at from private.m5_participants where state='revoked'")).rows;
  const exports=(await db.query('select actor_id::text,request_id::text,revoked_at from private.m5_privacy_requests where revoked_at is not null')).rows;
  // A revoked participant's accepted credential must not return as pending
  // when the invitation predates the participant in the restored snapshot.
  const invitations=(await db.query("select id::text from private.m5_invitations i where state='revoked' or exists(select 1 from private.m5_participants p where p.invitation_id=i.id and p.state='revoked') order by id")).rows;
  const content={version:2,backup_sha256:createHash('sha256').update(backup).digest('hex'),captured_at:new Date().toISOString(),participants,exports,invitations,
   erasure:'destructive erasure disabled; this overlay does not claim physical elimination'};
  const target=localPath(resolve('.supabase/m5-backups',randomUUID()+'.overlay.enc'));
  writeFileSync(target,sealBackup({'recovery-overlay.json':Buffer.from(JSON.stringify(content))},key),{flag:'wx',mode:0o600});
  return {overlay:relative(process.cwd(),target),revoked_participants:participants.length,revoked_exports:exports.length,closed_invitations:invitations.length};
 }finally{await db.query('rollback');await db.end();}
}
export async function rehearse(path,keyPath,overlayPath=null,denialProbes=[]){
 // Fixed denial-only probes for the isolated rehearsal; no caller-supplied SQL.
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 if(!Array.isArray(denialProbes)||denialProbes.length>16||denialProbes.some(p=>
  !p||!['invitation','participant','export'].includes(p.kind)||!uuid.test(p.user_id)||
  (p.kind==='export'&&!uuid.test(p.request_id))||
  (p.kind==='invitation'&&!/^[a-f0-9]{64}$/.test(p.token))))throw Error('M5_RESTORE_PROBE_INVALID');
 // Authenticate/decrypt before starting any restore process.
 const backup=readFileSync(localPath(path)),key=readFileSync(localPath(keyPath)),files=openBackup(backup,key);
 let overlay=null;
 if(overlayPath){
  const decoded=openBackup(readFileSync(localPath(overlayPath)),key);
  if(Object.keys(decoded).join(',')!=='recovery-overlay.json')throw Error('M5_OVERLAY_INVALID');
  overlay=JSON.parse(decoded['recovery-overlay.json']);
  if(overlay.version!==2||!Array.isArray(overlay.invitations))throw Error('M5_OVERLAY_REVOCATION_INVENTORY_REQUIRED');
  if(overlay.backup_sha256!==createHash('sha256').update(backup).digest('hex')||!Array.isArray(overlay.participants)||!Array.isArray(overlay.exports))throw Error('M5_OVERLAY_BACKUP_MISMATCH');
  for(const p of overlay.participants)if(!/^[a-f0-9-]{36}$/.test(p.user_id)||!/^[1-9][0-9]{0,18}$/.test(p.revision)||!Number.isFinite(Date.parse(p.revoked_at)))throw Error('M5_OVERLAY_INVALID');
  for(const p of overlay.exports)if(![p.actor_id,p.request_id].every(x=>/^[a-f0-9-]{36}$/.test(x))||!Number.isFinite(Date.parse(p.revoked_at)))throw Error('M5_OVERLAY_INVALID');
  if(new Set(overlay.invitations.map(i=>i.id)).size!==overlay.invitations.length||overlay.invitations.some(i=>!/^[a-f0-9-]{36}$/.test(i.id)))throw Error('M5_OVERLAY_INVALID');
 }
 if(Object.keys(files).sort().join(',')!=='database.dump,inventory.json,roles.sql')throw Error('M5_BACKUP_INCOMPLETE');
 const inv=JSON.parse(files['inventory.json']);
 if(inv.version!==3||typeof inv.expected?.security!=='string'||!Array.isArray(inv.expected.security_records)||!inv.expected.security_records.some(s=>JSON.parse(s).kind==='database'))throw Error('M5_BACKUP_DATABASE_SECURITY_INVENTORY_REQUIRED');
 if(![inv.locale?.datcollate,inv.locale?.datctype].every(s=>typeof s==='string'&&/^[A-Za-z0-9_.@-]+$/.test(s)))throw Error('M5_BACKUP_LOCALE_REQUIRED');
 if(!/^sha256:[a-f0-9]{64}$/.test(inv.image))throw Error('M5_IMAGE_INVALID');
 const name='financeiro-m5-restore-'+randomUUID(),label=randomUUID(),start=Date.now();let created=false;
 try{
  docker(['run','-d','--pull=never','--name',name,'--label','financeiro.m5.restore='+label,'--network','none',
   '--memory','1g','--cpus','2','--pids-limit','256',
   '-e','M5_COLLATE='+inv.locale.datcollate,'-e','M5_CTYPE='+inv.locale.datctype,
   '--user','postgres','--cap-drop','ALL','--security-opt','no-new-privileges','--tmpfs','/tmp:rw,mode=1777,size=512m',
   '--entrypoint','sh',inv.image,'-c','initdb -D /tmp/m5data -U supabase_admin --auth=trust --encoding=UTF8 --lc-collate="$M5_COLLATE" --lc-ctype="$M5_CTYPE" >/tmp/init.log 2>&1 && exec postgres -D /tmp/m5data -c listen_addresses= -c unix_socket_directories=/tmp']);created=true;
  let ready=false;const deadline=Date.now()+30000;
  while(Date.now()<deadline){const r=spawnSync('docker',['exec',name,'pg_isready','-h','/tmp','-U','supabase_admin'],{windowsHide:true});if(r.status===0){ready=true;break;}await pollDelay(100);}
  if(!ready)throw Error('M5_ISOLATED_RESTORE_NOT_READY');
  // PG17 preserves membership grantors. Execute those GRANTs as the original
  // platform grantor rather than rewriting their provenance or widening ACLs.
  const roles=files['roles.sql'].toString().replace(/^CREATE ROLE supabase_admin;\r?\n/m,'');
  // Preserve pg_dumpall's paired \restrict/\unrestrict in one psql session.
  docker(['exec','-i',name,'psql','-X','-v','ON_ERROR_STOP=1','-h','/tmp','-U','supabase_admin','-d','postgres'],Buffer.from(roles));
  // Only the freshly labelled network-none sandbox is targeted. Recreate the
  // database itself so pg_database_owner and database ACLs retain their meaning.
  docker(['exec','-i',name,'pg_restore','--exit-on-error','--create','--clean','--if-exists','-h','/tmp','-U','supabase_admin','-d','template1'],files['database.dump']);
  const query=sql=>JSON.parse(docker(['exec','-i',name,'psql','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-h','/tmp','-U','supabase_admin','-d','postgres'],Buffer.from("set search_path='';set TimeZone='UTC';"+sql)).toString().trim());
  const security=query(securitySql.replace(/^select md5/,'select to_json(md5').replace(' hash from (',') hash from ('));
  if(security!==inv.expected.security){
   const observed=query(securityRecordsSql);
   const key=r=>[r.kind,r.schema,r.table,r.name].join('|');
   const source=new Map(inv.expected.security_records.map(s=>{const r=JSON.parse(s);return[key(r),r];}));
   const differences=[];for(const s of observed){const r=JSON.parse(s),before=source.get(key(r));
    if(JSON.stringify(before)!==JSON.stringify(r))differences.push({object:key(r),fields:Object.keys(r).filter(k=>JSON.stringify(before?.[k])!==JSON.stringify(r[k])),...(differences.length===0&&['table','schema'].includes(r.kind)?{source_acl:before?.acl,restored_acl:r.acl}:{})});}
   console.log(JSON.stringify({security_catalog_differences:differences.slice(0,12),total:differences.length}));
   throw Error('M5_RESTORE_SECURITY_CATALOG_MISMATCH');
  }
  const sessions=query('select count(*)::int from auth.sessions;');
  if(sessions!==0)throw Error('M5_RESTORE_REACTIVATED_SESSION');
  const versions=query('select json_agg(version order by version) from supabase_migrations.schema_migrations;');
  if(JSON.stringify(versions)!==JSON.stringify(inv.expected.versions))throw Error('M5_RESTORE_VERSION_MISMATCH');
  for(const [table,hash] of Object.entries(inv.expected.hashes)){
   if(!/^(public|private|auth)\.[a-z][a-z0-9_]*$/.test(table))throw Error('M5_TABLE_INVALID');
   const [schema,relation]=table.split('.');
   const actual=query(`select to_json(md5(coalesce(string_agg(row_data,chr(10) order by row_data collate "C"),''))) from (select to_jsonb(t)::text row_data from "${schema}"."${relation}" t) x;`);
   if(actual!==hash)throw Error('M5_RESTORE_DATA_MISMATCH: '+table);
  }
  const users=query('select json_agg(id::text order by id) from auth.users;');
  if(JSON.stringify(users)!==JSON.stringify(inv.expected.users))throw Error('M5_RESTORE_IDENTITY_MISMATCH');
  let replay='not_exercised';
  if(inv.expected.replay){
   // Hex encoding makes the encrypted original payload data, never SQL source.
   const hex=Buffer.from(JSON.stringify(inv.expected.replay),'utf8').toString('hex');
   const original=`convert_from(decode('${hex}','hex'),'UTF8')::jsonb`;
   const r=query(`begin;set local role authenticated;do $$begin perform set_config('request.jwt.claim.sub',(${original})->>'actor_id',true);end$$;
    with original as(select ${original} p) select public.post_personal_movement((p->>'request_id')::uuid,p->'payload'->>'kind',
     (p->'payload'->>'account_id')::uuid,(p->'payload'->>'destination_account_id')::uuid,p->'payload'->>'amount_minor',
     (p->'payload'->>'effective_on')::date,p->'payload'->>'description',(p->'payload'->>'category_id')::uuid) from original;commit;`);
   if(JSON.stringify(r)!==JSON.stringify(inv.expected.replay.result)||r.replayed!==true)throw Error('M5_RESTORE_REPLAY_MISMATCH');
   for(const table of ['journal_entries','journal_lines','personal_operation_receipts']){
    const h=query(`select to_json(md5(coalesce(string_agg(row_data,chr(10) order by row_data collate "C"),''))) from (select to_jsonb(t)::text row_data from public.${table} t) x;`);
    if(h!==inv.expected.hashes['public.'+table])throw Error('M5_RESTORE_REPLAY_DUPLICATED_EFFECT');
   }
   replay='same receipt; no duplicate entries, lines or receipts';
  }
  const journal=query('select json_agg(x order by account_id) from (select account_id::text,sum(amount_minor)::text balance from public.journal_lines group by account_id) x;');
  if(JSON.stringify(journal??[])!==JSON.stringify(inv.expected.journal))throw Error('M5_RESTORE_BALANCE_MISMATCH');
  if(query('select to_json(exists(select 1 from public.journal_lines group by space_id,entry_id having sum(amount_minor)<>0));'))throw Error('M5_RESTORE_JOURNAL_UNBALANCED');
  if(query('select to_json(exists(select 1 from public.journal_lines l left join public.journal_entries e on (e.space_id,e.id)=(l.space_id,l.entry_id) where e.id is null));'))throw Error('M5_RESTORE_DANGLING_REFERENCE');
  if(inv.expected.probe){
   const {user_id,space_id}=inv.expected.probe;
   if(![user_id,space_id].every(s=>/^[a-f0-9-]{36}$/.test(s)))throw Error('M5_PROBE_INVALID');
   const rls=query(`begin;set local role authenticated;do $$begin perform set_config('request.jwt.claim.sub','${user_id}',true);end$$;
    select json_build_object('foreign_accounts',count(*) filter(where space_id<>'${space_id}'),'own_accounts',count(*) filter(where space_id='${space_id}')) from public.accounts;rollback;`);
   if(rls.foreign_accounts!==0)throw Error('M5_RESTORE_RLS_ISOLATION_FAILURE');
  }
  query(`begin;set local role anon;do $$begin
   begin if exists(select 1 from public.accounts) then raise exception 'M5_RESTORE_ANON_DATA_LEAK';end if;
   exception when insufficient_privilege then null;end;
   begin perform public.get_personal_account_snapshot();raise exception 'M5_RESTORE_ANON_RPC_ALLOWED';
   exception when insufficient_privilege then null;end;
  end$$;select to_json(true);rollback;`);
  let revocations={provided:false,newly_revoked:0,idempotent:false,gate_denied:false};
  if(overlay){
   const hex=Buffer.from(JSON.stringify(overlay),'utf8').toString('hex');
   const data=`convert_from(decode('${hex}','hex'),'UTF8')::jsonb`;
   const before=query(`select jsonb_build_object('all',coalesce(jsonb_agg(user_id::text),'[]'::jsonb),'active',coalesce(jsonb_agg(user_id::text) filter(where state='active'),'[]'::jsonb)) from private.m5_participants;`);
   // No tombstone schema or fabricated invitation is invented during recovery.
   // Existing identities whose admission is newer than the backup require an
   // explicit recovery decision; never discard their revocation as an UPDATE 0.
   if(overlay.participants.some(p=>inv.expected.users.includes(p.user_id)&&!before.all.includes(p.user_id)))throw Error('M5_RESTORE_REVOCATION_TARGET_MISSING');
   const apply=`begin;with d as(select jsonb_array_elements((${data})->'participants') r)
    update private.m5_participants p set state='revoked',revision=greatest(p.revision,(d.r->>'revision')::bigint),revoked_at=(d.r->>'revoked_at')::timestamptz from d where p.user_id=(d.r->>'user_id')::uuid;
    with d as(select jsonb_array_elements((${data})->'exports') r)
    update private.m5_privacy_requests p set revoked_at=coalesce(p.revoked_at,(d.r->>'revoked_at')::timestamptz) from d
    where p.actor_id=(d.r->>'actor_id')::uuid and p.request_id=(d.r->>'request_id')::uuid;
    with d as(select jsonb_array_elements((${data})->'invitations') r)
    update private.m5_invitations i set state='revoked' from d where i.id=(d.r->>'id')::uuid;commit;
    select jsonb_build_object(
     'participants',(select md5(coalesce(string_agg(to_jsonb(t)::text,chr(10) order by user_id),'')) from private.m5_participants t),
     'exports',(select md5(coalesce(string_agg(to_jsonb(t)::text,chr(10) order by actor_id,request_id),'')) from private.m5_privacy_requests t),
     'invitations',(select md5(coalesce(string_agg(to_jsonb(t)::text,chr(10) order by id),'')) from private.m5_invitations t));`;
   const first=query(apply),second=query(apply);if(JSON.stringify(first)!==JSON.stringify(second))throw Error('M5_OVERLAY_NOT_IDEMPOTENT');
   const changed=overlay.participants.filter(p=>before.active.includes(p.user_id));
   let gateDenied=false;
   const restoredRevoked=overlay.participants.filter(p=>before.all.includes(p.user_id));
   if(restoredRevoked.length){
    const p=restoredRevoked[0],sid=randomUUID();
    gateDenied=query(`begin;insert into auth.sessions(id,user_id,created_at) values('${sid}','${p.user_id}',now());set local role authenticated;
     do $$begin perform set_config('request.jwt.claim.sub','${p.user_id}',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','${p.user_id}','session_id','${sid}')::text,true);
      begin perform public.m5_request_gate();raise exception 'M5_RESTORED_ACCESS_REVIVED';exception when insufficient_privilege then
       if sqlerrm<>'PILOT_ACCESS_REVOKED' then raise;end if;end;end$$;select to_json(true);rollback;`);
   }
   revocations={provided:true,newly_revoked:changed.length,idempotent:true,gate_denied:gateDenied};
  }
  // A backup may predate a key revocation. Fail closed: a restore revokes every integration key,
  // and people generate new ones. Backups taken before the integration existed have no table.
  const integrationKeysRevoked=query(`begin;do $$declare n int:=0;begin
   if to_regclass('private.integration_clients') is not null then
    execute 'with r as(update private.integration_clients set revoked_at=statement_timestamp() where revoked_at is null returning 1) select count(*) from r' into n;
    if exists(select 1 from private.integration_clients where revoked_at is null) then raise exception 'M5_RESTORE_INTEGRATION_KEY_ACTIVE';end if;
   end if;perform set_config('m5.integration_keys_revoked',n::text,true);end$$;
   select to_json(current_setting('m5.integration_keys_revoked')::int);commit;`);
  for(const p of denialProbes){
   const sid=randomUUID(),invitation=p.kind==='invitation';
   if(p.kind==='export'){
    query(`begin;
     do $$begin
      if not exists(select 1 from private.m5_privacy_requests where actor_id='${p.user_id}' and request_id='${p.request_id}'
       and revoked_at is not null and expires_at>statement_timestamp()) then raise exception 'M5_RESTORE_EXPORT_REVOCATION_NOT_PROVEN';end if;
     end$$;
     insert into auth.sessions(id,user_id,created_at) values('${sid}','${p.user_id}',now());set local role authenticated;
     do $$begin
      perform set_config('request.jwt.claim.sub','${p.user_id}',true);
      perform set_config('request.jwt.claims',jsonb_build_object('sub','${p.user_id}','session_id','${sid}',
       'amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from now())))))::text,true);
      begin perform public.get_personal_privacy_package('${p.request_id}');raise exception 'M5_RESTORED_EXPORT_AVAILABLE';
      exception when insufficient_privilege then if sqlerrm<>'PRIVACY_PACKAGE_UNAVAILABLE' then raise;end if;end;
     end$$;select to_json(true);rollback;`);
    continue;
   }
   query(`begin;insert into auth.sessions(id,user_id,created_at) values('${sid}','${p.user_id}',now());set local role authenticated;
    do $$begin perform set_config('request.jwt.claim.sub','${p.user_id}',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','${p.user_id}','session_id','${sid}')::text,true);
     perform set_config('request.path','/rpc/${invitation?'accept_local_beta_invitation':'get_personal_account_snapshot'}',true);
     begin perform public.m5_request_gate();${invitation?`perform public.accept_local_beta_invitation('${p.token}');`:''}
      raise exception '${invitation?'M5_RESTORED_INVITATION_ACCEPTED':'M5_RESTORED_ACCESS_REVIVED'}';
     exception when insufficient_privilege then if sqlerrm<>'${invitation?'INVITATION_UNAVAILABLE':'PILOT_ACCESS_REVOKED'}' then raise;end if;end;
    end$$;select to_json(true);rollback;`);
  }
  const result={isolated_restore:'passed',denial_probes:denialProbes.length,elapsed_ms:Date.now()-start,migrations:versions.length,
   application_tables:Object.keys(inv.expected.hashes).filter(k=>!k.startsWith('auth.')).length,persistent_auth_tables:Object.keys(inv.expected.hashes).filter(k=>k.startsWith('auth.')).length,revived_sessions:sessions,network:'none',published_ports:0,security_catalog:'identical',database_security:'identical',rls_foreign_accounts:0,anonymous_access:'denied',balances:'identical',journal_balanced:true,replay,
   revocations,integration_keys_revoked:integrationKeysRevoked,limitations:['local synthetic exercise','physical erasure disabled; separate audit required','no operational RPO/RTO claim','external objects and keys not provisioned']};
  console.log(JSON.stringify(result));return result;
 }finally{
  if(created)cleanupRestore(name,label);
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [action,path,keyPath,overlayPath]=process.argv.slice(2);
 try{if(action==='capture')console.log(JSON.stringify(await capture()));else if(action==='overlay'&&path&&keyPath)console.log(JSON.stringify(await recoveryOverlay(path,keyPath)));
  else if(action==='rehearse'&&path&&keyPath)await rehearse(path,keyPath,overlayPath);else throw Error('Usage: capture | overlay <backup> <key> | rehearse <backup> <key> [overlay]');}
 catch(e){console.error(e.message);process.exitCode=1;}
}
