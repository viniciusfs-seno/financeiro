import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readLocalAuth } from './local-auth.mjs';
const mode=process.argv[2]??'dev';
if(!['dev','build','preview','build-homologacao','build-homologacao-https'].includes(mode))throw new Error('Modo local inválido');
const auth=await readLocalAuth();
// Only the public key enters Vite. No .env or credential file is written.
const args=mode.startsWith('build')?['build']:[...(mode==='preview'?['preview']:[]),'--host','127.0.0.1','--port',mode==='preview'?'4173':'5173','--strictPort'];
const child=spawn(process.execPath,[fileURLToPath(new URL('../node_modules/vite/bin/vite.js',import.meta.url)),...args],{
  cwd:fileURLToPath(new URL('../apps/web/',import.meta.url)),stdio:'inherit',
  env:{...process.env,VITE_SUPABASE_URL:mode==='build-homologacao-https'?'https://127.0.0.1:15424':auth.url,VITE_SUPABASE_PUBLISHABLE_KEY:auth.publicKey,
   VITE_FINANCEIRO_PROFILE:mode==='build-homologacao-https'?'homologacao-https-local':mode==='build-homologacao'?'homologacao-local':''},
});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',code=>{process.exitCode=code??1;});
child.on('error',()=>{console.error('Não foi possível iniciar o frontend local.');process.exitCode=1;});
