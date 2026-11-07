import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,sep} from 'node:path';

// Real worker fetches can bypass Playwright routing. A local synthetic server
// exercises HTTP redirects and unexpected responses without private artifacts.
for(const mode of ['redirect','unexpected','error'] as const)test(`M4 auditoria HTTP: ${mode} recusa instalação e não persiste resposta`,async({page})=>{
 let privateReads=0;
 const root=resolve('apps/web/dist');
 const server=createServer((request,response)=>{
  const path=new URL(request.url!,'http://localhost').pathname;
  if(path==='/'){response.setHeader('Content-Type','text/html');response.end('<!doctype html><title>Public worker audit</title>');return;}
  if(path==='/offline.html'){
   if(mode==='redirect'){response.writeHead(302,{Location:'/synthetic-private'});response.end();return;}
   response.writeHead(mode==='error'?503:200,{'Content-Type':'text/html'});response.end('synthetic-private-response');return;
  }
  if(path==='/synthetic-private'){privateReads++;response.end('synthetic-private-response');return;}
  const file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)||!existsSync(file)){response.writeHead(404);response.end();return;}
  response.setHeader('Content-Type',path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':path.endsWith('.png')?'image/png':'application/json');response.end(readFileSync(file));
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const address=server.address();if(!address||typeof address==='string')throw Error('Local audit server unavailable');
  await page.goto(`http://127.0.0.1:${address.port}/`);
  const result=await page.evaluate(async()=>{
   const registration=await navigator.serviceWorker.register('/service-worker.js');const worker=registration.installing!;
   if(!['redundant','activated'].includes(worker.state))await new Promise<void>(resolve=>worker.addEventListener('statechange',()=>{if(['redundant','activated'].includes(worker.state))resolve();}));
   return{state:worker.state,caches:await caches.keys()};
  });
  expect(result.state).toBe('redundant');expect(result.caches.filter(k=>k.startsWith('financeiro-public-'))).toEqual([]);expect(privateReads).toBe(0);
 }finally{await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});
