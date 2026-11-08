import {beforeEach,expect,it,vi} from 'vitest';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {publicPwa} from '../../pwa-build';

const io=vi.hoisted(()=>({files:new Map<string,string>(),written:new Map<string,string>()}));
vi.mock('node:fs',()=>({readFileSync:vi.fn((path:string,encoding?:string)=>{const value=io.files.get(path);if(value===undefined)throw Error('Missing synthetic build fixture');return encoding?value:Buffer.from(value);}),writeFileSync:vi.fn((path:string,value:string)=>io.written.set(path,value))}));
const root=resolve('synthetic-project'),out=resolve('synthetic-dist');
beforeEach(()=>{io.files.clear();io.written.clear();for(const path of ['manifest.webmanifest','offline.html','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png']){io.files.set(resolve(root,'public',path),'public '+path);io.files.set(resolve(out,path),'public '+path);}});
function build(entries:Record<string,{type:'chunk'|'asset';modules?:Record<string,object>;code?:string;source?:string}>,env:Record<string,string>={}){
 const plugin=publicPwa();(plugin.configResolved as unknown as (c:{root:string;env:Record<string,string>})=>void)({root,env});
 (plugin.writeBundle as unknown as (o:{dir:string},b:typeof entries)=>void)({dir:out},entries);
 const source=io.written.get(resolve(out,'service-worker.js'))!;return{source,digests:JSON.parse(source.match(/const DIGESTS = (.*);/)![1]) as Record<string,string>};
}
it('build demo sem ambiente exclui módulos Auth e SDK mesmo com nomes de chunks arbitrários',()=>{
 const entries={
  'assets/a.js':{type:'chunk' as const,modules:{'/repo/src/auth/ConnectedApp.tsx':{}},code:'old'},
  'assets/b.js':{type:'chunk' as const,modules:{'C:\\repo\\node_modules\\@supabase\\auth-js\\index.js':{}},code:'old'},
  'assets/public.js':{type:'chunk' as const,modules:{'/repo/src/DemoApp.tsx':{}},code:'old'},
 };for(const path of Object.keys(entries))io.files.set(resolve(out,path),'public compile output');const result=build(entries);expect(result.digests).not.toHaveProperty('/assets/a.js');expect(result.digests).not.toHaveProperty('/assets/b.js');expect(result.digests).toHaveProperty('/assets/public.js');
});
it('configuração pública literal e JWT nunca entram no precache mesmo em chunk não Auth',()=>{
 const entries={'assets/key.js':{type:'chunk' as const,modules:{},code:''},'assets/jwt.js':{type:'chunk' as const,modules:{},code:''}};
 io.files.set(resolve(out,'assets/key.js'),'synthetic-publishable-key');io.files.set(resolve(out,'assets/jwt.js'),'eyJsynthetic.payload.signature');const result=build(entries,{VITE_SUPABASE_PUBLISHABLE_KEY:'synthetic-publishable-key'});expect(result.digests).not.toHaveProperty('/assets/key.js');expect(result.digests).not.toHaveProperty('/assets/jwt.js');expect(result.source).not.toContain('synthetic-publishable-key');
});
it('hashes são calculados sobre os bytes finais locais, sem rede ou uso de código intermediário',()=>{
 io.files.set(resolve(out,'assets/public.js'),'final bytes');const result=build({'assets/public.js':{type:'chunk',modules:{'/repo/src/DemoApp.tsx':{}},code:'intermediate placeholder'}});expect(result.digests['/assets/public.js']).toBe(createHash('sha256').update('final bytes').digest('hex'));expect(result.digests['/assets/public.js']).not.toBe(createHash('sha256').update('intermediate placeholder').digest('hex'));
});
