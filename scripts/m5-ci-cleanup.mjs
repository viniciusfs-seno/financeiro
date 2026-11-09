// Cleanup only for a fresh GitHub-hosted Linux runner, never a developer volume.
import {execFileSync} from 'node:child_process';
import {existsSync,lstatSync,readdirSync,realpathSync,unlinkSync} from 'node:fs';
import {resolve,relative} from 'node:path';
const root=realpathSync(process.cwd());
if(process.platform!=='linux'||process.env.GITHUB_ACTIONS!=='true'||
 process.env.RUNNER_ENVIRONMENT!=='github-hosted'||!process.env.GITHUB_WORKSPACE||
 realpathSync(process.env.GITHUB_WORKSPACE)!==root)throw Error('M5_CI_CLEANUP_CONTEXT_DENIED');
const docker=args=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});
const ids=docker(['ps','-aq','--filter','label=financeiro.m5.restore']).trim().split(/\s+/).filter(Boolean);
let removed=0;
for(const id of ids){
 if(!/^[a-f0-9]{12,64}$/.test(id))throw Error('M5_CI_CLEANUP_ID_DENIED');
 const d=JSON.parse(docker(['inspect',id]))[0];
 if(!/^\/financeiro-m5-restore-[a-f0-9-]{36}$/.test(d.Name)||
 !/^[a-f0-9-]{36}$/.test(d.Config.Labels?.['financeiro.m5.restore']??'')||
 d.HostConfig.NetworkMode!=='none'||(d.HostConfig.Binds??[]).length||
 (d.Mounts??[]).some(m=>m.Type!=='tmpfs'))throw Error('M5_CI_CLEANUP_CONTAINER_DENIED');
 docker(['rm','-f',id]);removed++;
}
const dir=resolve(root,'.supabase/m5-backups');let files=0;
if(existsSync(dir)){
 for(const p of [resolve(root,'.supabase'),dir])if(lstatSync(p).isSymbolicLink())throw Error('M5_CI_CLEANUP_SYMLINK_DENIED');
 if(relative(root,realpathSync(dir))!=='.supabase/m5-backups')throw Error('M5_CI_CLEANUP_PATH_DENIED');
 for(const name of readdirSync(dir)){
  if(!/^[a-f0-9-]{36}\.(?:key|enc|overlay\.enc)$/.test(name))throw Error('M5_CI_CLEANUP_FILE_DENIED');
  const path=resolve(dir,name),stat=lstatSync(path);
  if(!stat.isFile()||stat.isSymbolicLink())throw Error('M5_CI_CLEANUP_FILE_DENIED');
  unlinkSync(path);files++;
 }
}
console.log(JSON.stringify({private_files_removed:files,isolated_containers_removed:removed}));
