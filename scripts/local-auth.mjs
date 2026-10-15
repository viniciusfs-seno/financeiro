// Node-only fixture utilities. Never import this module into browser source.
import { randomBytes,randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { connect,run } from './local-db.mjs';
export async function readLocalAuth() {
  const db=await connect();await db.end();
  let data;
  try {
    data=JSON.parse(run(process.execPath,[fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js',import.meta.url)),'status','--output','json'],{
      cwd:fileURLToPath(new URL('../',import.meta.url)),env:{...process.env,SUPABASE_TELEMETRY_DISABLED:'1',DO_NOT_TRACK:'1'},
    }));
  } catch {throw new Error('Não foi possível consultar a stack local; credenciais omitidas.');}
  if(data.API_URL!=='http://127.0.0.1:55421'||typeof data.ANON_KEY!=='string'||typeof data.SERVICE_ROLE_KEY!=='string')throw new Error('Destino local inválido');
  return {url:data.API_URL,publicKey:data.ANON_KEY,adminKey:data.SERVICE_ROLE_KEY};
}
export async function createLocalTestUser(auth,email=`s1b-${randomUUID()}@example.invalid`,password=randomBytes(24).toString('base64url')) {
  if(auth.url!=='http://127.0.0.1:55421'||!/^[\w.+-]+@example\.invalid$/.test(email))throw new Error('Somente usuários fictícios locais');
  const response=await fetch(auth.url+'/auth/v1/admin/users',{
    method:'POST',headers:{apikey:auth.publicKey,Authorization:`Bearer ${auth.adminKey}`,'Content-Type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true}),signal:AbortSignal.timeout(15000),
  });
  if(!response.ok)throw new Error('Falha ao criar usuário fictício; resposta omitida.');
  const value=await response.json();
  return {id:value.id,email,password};
}
