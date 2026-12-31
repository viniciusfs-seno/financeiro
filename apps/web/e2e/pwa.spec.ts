import {test,expect,type Page} from '@playwright/test';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {publicBuildServer} from './pwa-server';

const manifestPath='apps/web/dist/manifest.webmanifest';
const probePath='apps/web/dist/m4-private-probe.json';

async function controlled(page:Page,origin=''){await page.goto(origin+'/entrar');expect(await page.evaluate(()=>!!navigator.serviceWorker)).toBe(true);await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.reload();await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);}
test('M4 auditoria: resposta inesperada em URL pública não persiste no precache',async({page})=>{
 const path='apps/web/dist/offline.html',original=readFileSync(path);
 try{
  writeFileSync(path,'<!doctype html><title>synthetic-private-response</title><p>synthetic-private-response</p>');
  await page.goto('/entrar');
  const state=await page.evaluate(async()=>{
   const registration=await navigator.serviceWorker.register('/service-worker.js',{scope:'/'});
   const worker=registration.installing??registration.waiting??registration.active;
   if(worker&&!['activated','redundant'].includes(worker.state))await new Promise<void>(resolve=>worker.addEventListener('statechange',()=>{if(['activated','redundant'].includes(worker.state))resolve();}));
   let leaked=false;for(const key of await caches.keys())if(key.startsWith('financeiro-public-')){const response=await(await caches.open(key)).match('/offline.html');if(response&&(await response.text()).includes('synthetic-private-response'))leaked=true;}
   return {leaked,state:worker?.state};
  });
  expect(state.leaked).toBe(false);expect(state.state).toBe('redundant');
 }finally{writeFileSync(path,original);}
});
test('M4 PWA: manifest, ícones e atalhos públicos não executam operações',async({page})=>{
 const writes:string[]=[];page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname.startsWith('/rest/v1/rpc/'))writes.push('RPC');});await controlled(page);
 const manifest=await (await page.request.get('/manifest.webmanifest')).json();expect(manifest.name).toBe('Financeiro');expect(manifest.start_url).toBe('/app');expect(manifest.shortcuts.map((s:{url:string})=>s.url)).toEqual(['/app/vencimentos','/app/novo-lancamento','/app','/app/planejamento']);
 for(const icon of manifest.icons){const response=await page.request.get(icon.src);expect(response.ok()).toBe(true);const bytes=await response.body();expect(bytes.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');const size=Number(icon.sizes.split('x')[0]);expect(bytes.readUInt32BE(16)).toBe(size);expect(bytes.readUInt32BE(20)).toBe(size);}
 const paths=await page.evaluate(async()=>{const keys=await caches.keys(),paths:string[]=[];for(const key of keys)if(key.startsWith('financeiro-public-')){const cache=await caches.open(key);paths.push(...(await cache.keys()).map(r=>new URL(r.url).pathname));}return paths;});expect(paths).toContain('/offline.html');expect(paths).not.toContain('/index.html');expect(paths.every(p=>p.startsWith('/assets/')||p.startsWith('/icons/')||p==='/offline.html'||p==='/manifest.webmanifest')).toBe(true);expect(writes).toHaveLength(0);
 const noAuthBootstrap=await page.evaluate(async()=>{for(const name of await caches.keys())if(name.startsWith('financeiro-public-')){const cache=await caches.open(name);for(const request of await cache.keys())if(new URL(request.url).pathname.endsWith('.js')){const source=await(await cache.match(request))!.text();if(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(source)||source.includes('http://127.0.0.1:15421'))return false;}}return true;});expect(noAuthBootstrap).toBe(true);
});
test('M4 PWA: Authorization, RPC e respostas privadas nunca substituem o cache público',async({page})=>{
 await controlled(page);
 // Use real HTTP files: WebKit service-worker requests can bypass page.route.
 // These synthetic files are only in ignored build output, never product routes.
 const original=readFileSync(manifestPath);
 try{
 writeFileSync(probePath,JSON.stringify({syntheticPrivateMarker:true}));
 writeFileSync(manifestPath,JSON.stringify({...JSON.parse(original.toString()),syntheticPrivateMarker:true}));
 const results=await page.evaluate(async()=>{const a=await fetch('/m4-private-probe.json',{headers:{Authorization:'Bearer synthetic-marker'},cache:'no-store'}),b=await fetch('/rest/v1/rpc/private_probe',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}),c=await fetch('/manifest.webmanifest',{headers:{Authorization:'Bearer synthetic-marker'},cache:'no-store'});return[(await a.json()).syntheticPrivateMarker,b.status,(await c.json()).syntheticPrivateMarker];});expect(results).toEqual([true,404,true]);
 const clean=await page.evaluate(async()=>{for(const key of await caches.keys())if(key.startsWith('financeiro-public-')){const c=await caches.open(key);for(const r of await c.keys()){const path=new URL(r.url).pathname;if(path.includes('private-probe')||path.startsWith('/rest/'))return false;if(path==='/manifest.webmanifest'&&(await (await c.match(r))!.json()).syntheticPrivateMarker)return false;}}return true;});expect(clean).toBe(true);
 }finally{writeFileSync(manifestPath,original);unlinkSync(probePath);}
});
test('M4 PWA: abertura offline é genérica e reconexão não envia dinheiro',async({page})=>{
 const server=await publicBuildServer();try{
  await controlled(page,server.origin);let writes=0;page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname.startsWith('/rest/v1/rpc/'))writes++;});
  // Interrupt the actual origin: Chromium can keep SW fetches online while
  // context.setOffline affects only page targets. Do not mistake that for loss.
  await server.stop();await page.goto(server.origin+'/app/planejamento');await expect(page.getByRole('heading',{name:'Não foi possível conectar'})).toBeVisible();await expect(page.getByText('Esta tela não contém seus registros.',{exact:false})).toBeVisible();await expect(page.getByText('Nenhum pedido será enviado automaticamente quando a conexão voltar.')).toBeVisible();await server.start();await page.goto(server.origin+'/entrar');await expect(page.locator('h1').first()).toBeVisible();await expect(page.getByRole('heading',{name:'Não foi possível conectar'})).toHaveCount(0);expect(writes).toBe(0);
 }finally{await server.stop();}
});
test('M4 auditoria: cache corrompido e parcial nunca servem conteúdo inesperado offline',async({page})=>{
 const server=await publicBuildServer();try{
  await controlled(page,server.origin);
  await page.evaluate(async()=>{const key=(await caches.keys()).find(k=>k.startsWith('financeiro-public-'))!;await(await caches.open(key)).put('/offline.html',new Response('synthetic-private-response'));});
  await server.stop();const response=await page.goto(server.origin+'/app');expect(response?.status()).toBe(503);await expect(page.getByText('Conexão indisponível. Nenhum registro está disponível offline.',{exact:true})).toBeVisible();await expect(page.getByText('synthetic-private-response')).toHaveCount(0);
  expect(await page.evaluate(async()=>{for(const key of await caches.keys())if(key.startsWith('financeiro-public-')&&await(await caches.open(key)).match('/offline.html'))return true;return false;})).toBe(false);
 }finally{await server.stop();}
});
test('M4 auditoria: duas abas retêm versão antiga e ativação normal limpa somente caches próprios',async({page,context})=>{
 await controlled(page);const old=await page.evaluate(async()=>{await caches.open('other-app-public');return(await caches.keys()).find(k=>k.startsWith('financeiro-public-'))!;});
 const second=await context.newPage();await second.goto('/entrar');const workerPath='apps/web/dist/service-worker.js',original=readFileSync(workerPath);
 try{
  writeFileSync(workerPath,original.toString().replace(/financeiro-public-[a-f0-9]+/,'financeiro-public-audit-two-tabs'));
  await page.evaluate(async()=>{await(await navigator.serviceWorker.getRegistration())!.update();});await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);
  await page.close();expect(await second.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);await second.close();
  const reopened=await context.newPage();await reopened.goto('/entrar');await expect.poll(()=>reopened.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return!!r?.active&&!r.waiting;})).toBe(true);
  const keys=await reopened.evaluate(()=>caches.keys());expect(keys).not.toContain(old);expect(keys).toContain('financeiro-public-audit-two-tabs');expect(keys).toContain('other-app-public');await reopened.close();
 }finally{writeFileSync(workerPath,original);if(!second.isClosed())await second.close();}
});
