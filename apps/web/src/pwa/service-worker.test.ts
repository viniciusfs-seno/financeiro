import {describe,expect,it,vi} from 'vitest';
import {runInNewContext} from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
import {serviceWorkerSource} from './sw-source';

const origin='https://financeiro.example.invalid';
function worker(){
 const handlers=new Map<string,(event:unknown)=>void>();
 const body=(path:string)=>path==='/offline.html'?'offline público':'public asset';
 const cache={put:vi.fn(async()=>{}),delete:vi.fn(async()=>true),match:vi.fn(async(path:string)=>new Response(body(path)))};
 const caches={open:vi.fn(async()=>cache),keys:vi.fn(async()=>['other-app','financeiro-public-old','financeiro-public-new']),delete:vi.fn(async()=>true)};
 const fetch=vi.fn(async(request:Request)=>new Response(body(new URL(request.url).pathname)));
 const skipWaiting=vi.fn(),claim=vi.fn();
 class BrowserRequest extends Request{constructor(path:string,init:RequestInit){super(new URL(path,origin),init);}}
 const paths=['/offline.html','/assets/app-abc.js','/manifest.webmanifest'];
 const digests=Object.fromEntries(paths.map(path=>[path,createHash('sha256').update(body(path)).digest('hex')]));
 runInNewContext(serviceWorkerSource('new',paths,digests),{self:{location:{origin},addEventListener:(name:string,handler:(e:unknown)=>void)=>handlers.set(name,handler),skipWaiting,clients:{claim}},caches,fetch,Request:BrowserRequest,Response,URL,crypto:webcrypto,Uint8Array});
 function request(path:string,options:{method?:string;mode?:string;authorization?:boolean}={}){let result:Promise<Response>|undefined;handlers.get('fetch')!({request:{url:path.startsWith('http')?path:origin+path,method:options.method??'GET',mode:options.mode??'cors',headers:new Headers(options.authorization?{Authorization:'Bearer synthetic-marker'}:{})},respondWith:(value:Promise<Response>)=>{result=value;}});return result;}
 return{handlers,cache,caches,fetch,skipWaiting,claim,request};
}
describe('política pública do service worker',()=>{
 it('instala bytes exatos da lista explícita sem cookies, redirects ou ativação forçada',async()=>{const w=worker();let work:Promise<unknown>|undefined;w.handlers.get('install')!({waitUntil:(p:Promise<unknown>)=>work=p});await work;const requests=w.fetch.mock.calls.map(([r])=>r);expect(requests.map(r=>new URL(r.url).pathname)).toEqual(['/offline.html','/assets/app-abc.js','/manifest.webmanifest']);expect(requests.every(r=>r.credentials==='omit'&&r.cache==='reload'&&r.redirect==='error')).toBe(true);expect(w.cache.put).toHaveBeenCalledTimes(3);expect(w.skipWaiting).not.toHaveBeenCalled();expect(w.handlers.has('message')).toBe(false);expect(w.handlers.has('sync')).toBe(false);expect(w.handlers.has('push')).toBe(false);});
 it('ativa somente após o ciclo normal e remove apenas caches próprios antigos',async()=>{const w=worker();let work:Promise<unknown>|undefined;w.handlers.get('activate')!({waitUntil:(p:Promise<unknown>)=>work=p});await work;expect(w.caches.delete.mock.calls).toEqual([['financeiro-public-old']]);expect(w.claim).not.toHaveBeenCalled();});
 it.each([
  ['RPC POST','/rest/v1/rpc/anything',{method:'POST'}],['Auth','/auth/v1/user',{}],['API navegada','/api/private',{mode:'navigate'}],
  ['origem externa','https://other.example.invalid/assets/app-abc.js',{}],['asset com Authorization','/assets/app-abc.js',{authorization:true}],
  ['query não permitida','/assets/app-abc.js?user=synthetic',{}],['recibo','/receipts/private.json',{}],['HTML de bootstrap','/index.html',{}],
 ])('%s não lê nem grava cache',(_label,path,options)=>{const w=worker();expect(w.request(path,options)).toBeUndefined();expect(w.caches.open).not.toHaveBeenCalled();expect(w.fetch).not.toHaveBeenCalled();});
 it('navegação offline usa apenas a tela genérica, sem guardar resposta autenticada',async()=>{const w=worker();w.fetch.mockRejectedValueOnce(TypeError('offline'));const response=await w.request('/app/planejamento',{mode:'navigate'});expect(await response?.text()).toBe('offline público');expect(w.cache.match).toHaveBeenCalledWith('/offline.html');expect(w.cache.put).not.toHaveBeenCalled();});
 it('assets ausentes são buscados sem criar cache dinâmico',async()=>{const w=worker();w.cache.match.mockResolvedValueOnce(undefined as unknown as Response);expect(await (await w.request('/assets/app-abc.js'))?.text()).toBe('public asset');expect(w.fetch).toHaveBeenCalledTimes(1);expect(w.cache.put).not.toHaveBeenCalled();});
 it.each(['body','redirect','status','opaque','url','network','quota'])('instalação recusa %s e apaga somente o cache incompleto',async(kind)=>{
  const w=worker(),response=new Response(kind==='body'?'synthetic private response':'offline público',{status:kind==='status'?500:200});
  if(kind==='redirect')Object.defineProperty(response,'redirected',{value:true});
  if(kind==='opaque')Object.defineProperty(response,'type',{value:'opaque'});
  if(kind==='url')Object.defineProperty(response,'url',{value:origin+'/private'});
  if(kind==='quota')w.cache.put.mockRejectedValueOnce(new DOMException('Quota exceeded','QuotaExceededError'));
  else if(kind==='network')w.fetch.mockRejectedValueOnce(TypeError('connection lost'));
  else w.fetch.mockResolvedValueOnce(response);
  let work:Promise<unknown>|undefined;w.handlers.get('install')!({waitUntil:(p:Promise<unknown>)=>work=p});await expect(work).rejects.toThrow();expect(w.caches.delete).toHaveBeenCalledWith('financeiro-public-new');if(kind!=='quota')expect(w.cache.put).not.toHaveBeenCalled();
 });
 it('cache corrompido não é servido e offline parcial falha genericamente sem dados',async()=>{const w=worker();w.fetch.mockRejectedValueOnce(TypeError('offline'));w.cache.match.mockResolvedValueOnce(new Response('synthetic private response'));const response=await w.request('/app',{mode:'navigate'});expect(response?.status).toBe(503);expect(await response?.text()).not.toContain('synthetic private response');expect(w.cache.delete).toHaveBeenCalledWith('/offline.html');expect(w.cache.put).not.toHaveBeenCalled();});
 it('armazenamento indisponível mantém rede para asset e fallback offline genérico',async()=>{const w=worker();w.caches.open.mockRejectedValue(new DOMException('Storage unavailable','SecurityError'));expect(await(await w.request('/assets/app-abc.js'))?.text()).toBe('public asset');w.fetch.mockRejectedValueOnce(TypeError('offline'));const response=await w.request('/app',{mode:'navigate'});expect(response?.status).toBe(503);expect(await response?.text()).toContain('Nenhum registro está disponível offline');expect(w.cache.put).not.toHaveBeenCalled();});
});
