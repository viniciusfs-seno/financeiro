import { spawnSync } from 'node:child_process';
import { createServer } from 'node:https';
import { request } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const frontend = 'https://127.0.0.1:4174';
const allowed = new Set(['/auth/v1/token','/auth/v1/user','/auth/v1/verify','/auth/v1/logout']);
const directory = mkdtempSync(join(tmpdir(),'financeiro-pilot-tls-'));
const keyPath = join(directory,'key.pem');
const certPath = join(directory,'cert.pem');
let tls;
try {
 const generators = process.platform==='win32'
  ? ['openssl',join(process.env.ProgramFiles ?? 'C:/Program Files','Git','usr','bin','openssl.exe')]
  : ['openssl'];
 const args = ['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1',
  '-addext','subjectAltName=IP:127.0.0.1','-keyout',keyPath,'-out',certPath];
 if (!generators.some(executable=>spawnSync(executable,args,{stdio:'ignore',windowsHide:true}).status===0)) {
  throw Error('OpenSSL indisponível para criar TLS local de teste');
 }
 tls = {key:readFileSync(keyPath),cert:readFileSync(certPath)};
} finally {
 rmSync(keyPath,{force:true});
 rmSync(certPath,{force:true});
 rmdirSync(directory);
}

const api = createServer(tls,(req,res)=>{
 const path = req.url ?? '';
 const endpoint = path.split('?',1)[0];
 const matches = allowed.has(endpoint)||/^\/rest\/v1\/rpc\/[a-z][a-z0-9_]*$/.test(endpoint);
 if (!matches || req.headers.origin!==frontend || !['GET','POST','PUT','OPTIONS'].includes(req.method)) {
  res.writeHead(404,{'cache-control':'no-store'}).end();
  return;
 }
 const headers={...req.headers,host:'127.0.0.1:15421'};
 const upstream=request({host:'127.0.0.1',port:15421,path,method:req.method,headers},response=>{
  const forwarded={...response.headers,'cache-control':'no-store'};
  delete forwarded['set-cookie'];
  res.writeHead(response.statusCode ?? 502,forwarded);
  response.pipe(res);
 });
 upstream.setTimeout(15000,()=>upstream.destroy());
 upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502,{'cache-control':'no-store'});res.end();});
 res.on('close',()=>upstream.destroy());
 req.pipe(upstream);
});

await new Promise((resolve,reject)=>{
 api.once('error',reject);
 api.listen(15424,'127.0.0.1',resolve);
});
try {
 const web = await preview({root:fileURLToPath(new URL('../apps/web/',import.meta.url)),
  preview:{host:'127.0.0.1',port:4174,strictPort:true,https:tls}});
 const close=()=>{api.close();web.httpServer.close();};
 process.once('SIGINT',close);
 process.once('SIGTERM',close);
 console.log('Homologação sintética HTTPS pronta em loopback');
} catch(error) {
 api.close();
 throw error;
}
