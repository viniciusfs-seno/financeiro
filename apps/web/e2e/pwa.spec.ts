import {test,expect,type Page} from '@playwright/test';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';

const manifestPath='apps/web/dist/manifest.webmanifest';
const probePath='apps/web/dist/m4-private-probe.json';

async function controlled(page:Page){await page.goto('/demo');expect(await page.evaluate(()=>!!navigator.serviceWorker)).toBe(true);await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.reload();await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);}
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
test('M4 PWA: abertura offline é genérica e reconexão não envia dinheiro',async({page,context})=>{
 await controlled(page);let writes=0;page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname.startsWith('/rest/v1/rpc/'))writes++;});await context.setOffline(true);await page.goto('/app/planejamento');await expect(page.getByRole('heading',{name:'Não foi possível conectar'})).toBeVisible();await expect(page.getByText('Esta tela não contém seus registros.',{exact:false})).toBeVisible();await expect(page.getByText('Nenhum pedido será enviado automaticamente quando a conexão voltar.')).toBeVisible();await context.setOffline(false);await page.goto('/demo');await expect(page.locator('.app-shell')).toBeVisible();expect(writes).toBe(0);
});
