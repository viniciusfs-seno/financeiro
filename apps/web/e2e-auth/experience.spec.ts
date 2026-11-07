import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {readLocalAuth,createLocalTestUser,type LocalTestUser} from '../../../scripts/local-auth.mjs';
import {navigateArea} from './navigation';

let auth:Awaited<ReturnType<typeof readLocalAuth>>;
test.use({serviceWorkers:'allow'});
test.beforeAll(async()=>{auth=await readLocalAuth();});
async function ready(){
 const user=await createLocalTestUser(auth),response=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
 if(!response.ok)throw Error('Synthetic Auth unavailable; body omitted');
 const token=(await response.json()).access_token;
 async function rpc(method:string,body:unknown={}){const r=await fetch(auth.url+'/rest/v1/rpc/'+method,{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(`Synthetic RPC ${method}: ${r.status}; body omitted`);return r.json();}
 await rpc('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Conforto fictício M4',p_timezone:'UTC',p_account_name:'Conta fictícia M4',p_opening_amount_minor:'100000',p_opening_on:'2020-01-01'});
 return{user,rpc};
}
async function login(page:Page,user:LocalTestUser){await page.goto('/entrar');await page.getByLabel('E-mail de teste').fill(user.email);await page.locator('input[type="password"]').evaluate((element,password)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(element,password);element.dispatchEvent(new Event('input',{bubbles:true}));},user.password);await page.getByRole('button',{name:'Entrar',exact:true}).click();await page.waitForURL('**/app');await expect(page.getByTestId('personal-total')).toBeVisible();}
async function controlled(page:Page){await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.reload();await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);await expect(page.getByTestId('personal-total')).toBeVisible();}
async function previewCreation(page:Page){await page.goto('/app/recorrencias');await page.getByRole('button',{name:'Criar recorrência',exact:true}).click();await page.getByLabel('Nome',{exact:true}).fill('Pedido preservado fictício M4');await page.getByRole('button',{name:'Consultar prévia',exact:true}).click();await expect(page.getByRole('heading',{name:'Confira a prévia.',exact:true})).toBeVisible();}

test('M4: preferências persistem por usuário, sem cache de sessão ou efeitos financeiros',async({page})=>{
 const a=await ready(),b=await ready();await login(page,a.user);await page.goto('/app/ajustes');
 await page.getByRole('combobox',{name:'Tema',exact:true}).selectOption('dark');await page.getByRole('checkbox',{name:'Ocultar valores',exact:true}).check();await page.getByRole('combobox',{name:'Movimento',exact:true}).selectOption('reduced');await page.getByRole('combobox',{name:'Apresentação das informações',exact:true}).selectOption('compact');await page.getByRole('button',{name:'Subir Abrir Planejamento',exact:true}).click();
 await page.getByRole('button',{name:'Salvar preferências',exact:true}).click();await expect(page.getByText('Preferências salvas para este usuário.',{exact:true})).toBeVisible();
 await page.reload();await expect(page.getByRole('combobox',{name:'Tema',exact:true})).toHaveValue('dark');await expect(page.getByRole('checkbox',{name:'Ocultar valores',exact:true})).toBeChecked();await expect(page.locator('html')).toHaveAttribute('data-motion','reduced');await expect(page.locator('html')).toHaveAttribute('data-density','compact');
 const persisted=await a.rpc('get_personal_experience_preferences');expect(persisted.revision).toBe('1');expect(persisted.preferences.shortcuts.slice(0,4)).toEqual(['central','movement','planning','panorama']);expect((await a.rpc('get_personal_account_snapshot')).total_balance_minor).toBe('100000');
 expect(await page.evaluate(()=>Object.keys(localStorage))).toEqual([]);
 expect(await page.evaluate(()=>Object.keys(sessionStorage).every(key=>key.startsWith('financeiro.local.auth')))).toBe(true);
 const cached=await page.evaluate(async()=>{const paths:string[]=[];for(const k of await caches.keys())if(k.startsWith('financeiro-public-'))for(const r of await(await caches.open(k)).keys())paths.push(new URL(r.url).pathname);return paths;});expect(cached.some(p=>/auth|rest|receipt|preferences|\/app/.test(p))).toBe(false);
 await page.getByRole('button',{name:'Sair desta sessão',exact:true}).first().click();await login(page,b.user);await page.goto('/app/ajustes');await expect(page.getByRole('combobox',{name:'Tema',exact:true})).toHaveValue('system');await expect(page.getByRole('checkbox',{name:'Ocultar valores',exact:true})).not.toBeChecked();expect((await b.rpc('get_personal_experience_preferences')).revision).toBe('0');
 await page.getByRole('button',{name:'Sair desta sessão',exact:true}).first().click();await login(page,a.user);await page.goto('/app/ajustes');await expect(page.getByRole('combobox',{name:'Tema',exact:true})).toHaveValue('dark');await expect(page.getByRole('checkbox',{name:'Ocultar valores',exact:true})).toBeChecked();
});

test('M4: offline não envia comando na reconexão; replay exige decisão explícita',async({page,context})=>{
 const f=await ready();await login(page,f.user);await previewCreation(page);let commands=0;page.on('request',r=>{if(new URL(r.url()).pathname.endsWith('/rpc/create_personal_recurrence'))commands++;});
 await context.setOffline(true);await page.getByRole('button',{name:'Confirmar decisão',exact:true}).click();await expect(page.getByRole('button',{name:'Recuperar pedido original',exact:true})).toBeVisible();expect(commands).toBe(0);
 await context.setOffline(false);await expect(page.getByRole('button',{name:'Recuperar pedido original',exact:true})).toBeEnabled();expect((await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100})).items.length).toBe(0);expect(commands).toBe(0);
 await page.getByRole('button',{name:'Recuperar pedido original',exact:true}).click();await expect(page.getByRole('heading',{name:'Decisão confirmada.',exact:true})).toBeVisible();expect(commands).toBe(1);expect((await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100})).items.length).toBe(1);expect((await f.rpc('get_personal_account_snapshot')).total_balance_minor).toBe('100000');
});

test('M4: versão aguardando não descarta COMMIT incerto nem muda UUID/payload do replay',async({page,context})=>{
 const f=await ready();await login(page,f.user);await controlled(page);await previewCreation(page);
 // WebKit SW-controlled fetches bypass Playwright routing. Drop the first real
 // successful response at the transport boundary instead; never mock the COMMIT.
 // Only one-way payload hashes are exposed to the test, never bodies or tokens.
 await page.evaluate(()=>{
  const real=window.fetch.bind(window),hashes:string[]=[];Reflect.set(window,'m4TransportHashes',hashes);
  window.fetch=async(input,init)=>{if(new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/rpc/create_personal_recurrence')){
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(init?.body??'')));hashes.push([...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join(''));const response=await real(input,init);if(hashes.length===1&&response.ok)throw new TypeError('Synthetic response loss after real COMMIT');return response;
  }return real(input,init);};
 });
 await page.getByRole('button',{name:'Confirmar decisão',exact:true}).click();await expect(page.getByRole('button',{name:'Recuperar pedido original',exact:true})).toBeVisible();expect((await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100})).items.length).toBe(1);
 const second=await context.newPage();await second.goto('/demo');expect(await second.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 const workerPath='apps/web/dist/service-worker.js',original=readFileSync(workerPath);let navigations=0;page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations++;});
 try{
 writeFileSync(workerPath,original.toString().replace(/financeiro-public-[a-f0-9]+/,'financeiro-public-m4-synthetic-update'));
 await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();if(!r)throw Error('Registration missing');await r.update();});
 await expect(page.getByText('Atualização disponível.',{exact:false})).toBeVisible();await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);expect(navigations).toBe(0);
 expect(await second.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);await second.close();expect(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);
 await expect(page.getByRole('button',{name:'Recuperar pedido original',exact:true})).toBeVisible();await page.getByRole('button',{name:'Recuperar pedido original',exact:true}).click();await expect(page.getByText('Pedido recuperado por replay.',{exact:true})).toBeVisible();const hashes=await page.evaluate(()=>Reflect.get(window,'m4TransportHashes') as string[]);expect(hashes.length).toBe(2);expect(hashes[0]===hashes[1]).toBe(true);expect((await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100})).items.length).toBe(1);expect(navigations).toBe(0);expect((await f.rpc('get_personal_account_snapshot')).total_balance_minor).toBe('100000');
 }finally{writeFileSync(workerPath,original);if(!second.isClosed())await second.close();}
});

test('M4: mobile, teclado, movimento reduzido e temas mantêm jornadas financeiras acessíveis',async({page})=>{
 const f=await ready();await page.emulateMedia({reducedMotion:'reduce'});await login(page,f.user);
 for(const width of [320,360,390,768,1440]){await page.setViewportSize({width,height:900});await page.goto('/app/vencimentos');await expect(page.getByRole('heading',{name:'Central de vencimentos',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(width<=390){const toggle=page.locator('.mobile-more summary');await toggle.click();const areas=page.getByRole('navigation',{name:'Outras áreas no celular'});await expect(areas).toBeVisible();const geometry=await areas.evaluate(menu=>({columns:getComputedStyle(menu).gridTemplateColumns,links:[...menu.querySelectorAll('a')].map(link=>{const r=link.getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right,client:link.clientWidth,scroll:link.scrollWidth};})}));expect(geometry.links).toHaveLength(6);expect(geometry.columns.trim().split(/\s+/)).toHaveLength(1);expect(geometry.links.every((link,index)=>link.scroll<=link.client&&link.left>=0&&link.right<=width&&(!index||link.top>=geometry.links[index-1].bottom))).toBe(true);await toggle.focus();await page.keyboard.press('Escape');await expect(toggle).toBeFocused();}
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))).toEqual([]);}
 // Reflow equivalent to a 1280px desktop at 200% browser zoom. CSS `zoom:2`
 // does not update media-query breakpoints and is not that browser behavior.
 // This is synthetic layout evidence, not physical OS/browser homologation.
 await page.setViewportSize({width:640,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.getByRole('button',{name:'Ações rápidas',exact:true})).toBeInViewport();
 await page.setViewportSize({width:390,height:844});const more=page.locator('.mobile-more summary');await more.focus();await page.keyboard.press('Enter');await expect(page.getByRole('navigation',{name:'Outras áreas no celular'})).toBeVisible();await page.keyboard.press('Escape');await expect(more).toBeFocused();await expect(page.getByRole('navigation',{name:'Outras áreas no celular'})).not.toBeVisible();
 await page.getByRole('button',{name:'Ações rápidas',exact:true}).click();const quick=page.getByRole('navigation',{name:'Ações rápidas no celular'});await expect(quick.getByRole('link').first()).toHaveText('Consultar vencimentos');await quick.getByRole('link',{name:'Abrir Planejamento',exact:true}).click();await expect(page.getByRole('heading',{name:'Planejamento',exact:true}).first()).toBeVisible();
 await page.goto('/app/ajustes');await expect(page.locator('html')).toHaveAttribute('data-motion','reduced');await page.getByRole('combobox',{name:'Tema',exact:true}).selectOption('dark');const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))).toEqual([]);expect((await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100})).items.length).toBe(0);expect((await f.rpc('get_personal_account_snapshot')).total_balance_minor).toBe('100000');
});

test('M4 auditoria: SW ativo, conflito de conta atualiza leitura e preserva outro pedido incerto',async({page})=>{
 const f=await ready();await login(page,f.user);await controlled(page);await previewCreation(page);
 await page.evaluate(()=>{
  const real=window.fetch.bind(window);let lost=false;
  window.fetch=async(input,init)=>{const response=await real(input,init);if(!lost&&new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/rpc/create_personal_recurrence')&&response.ok){lost=true;throw TypeError('Synthetic response loss after COMMIT');}return response;};
 });
 await page.getByRole('button',{name:'Confirmar decisão',exact:true}).click();await expect(page.getByRole('button',{name:'Recuperar pedido original',exact:true})).toBeVisible();await page.getByRole('button',{name:'Minimizar e consultar registros',exact:true}).click();
 await navigateArea(page,'Contas');await page.getByRole('link',{name:'Adicionar conta manual',exact:true}).click();
 const id=randomUUID();await page.evaluate(id=>{Object.defineProperty(crypto,'randomUUID',{value:()=>id});},id);
 await page.getByLabel('Nome da conta',{exact:true}).fill('Intenção local fictícia M4');await page.getByLabel('Saldo inicial (R$)').fill('0,00');await page.getByLabel('Data de abertura').fill('2020-01-02');await page.getByRole('button',{name:'Revisar conta',exact:true}).click();
 await f.rpc('create_personal_asset_account',{p_request_id:id,p_name:'Conta vencedora fictícia M4',p_opening_amount_minor:'0',p_opening_on:'2020-01-02'});
 await page.getByRole('button',{name:'Criar conta manual',exact:true}).click();await expect(page.getByRole('alert')).toContainText('outros dados');expect(await page.getByRole('heading',{name:'Sua conta está criada.',exact:true}).count()).toBe(0);
 await page.getByRole('button',{name:'Fechar e conferir contas',exact:true}).click();await expect(page.getByRole('heading',{name:'Conta vencedora fictícia M4',exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Intenção local fictícia M4',exact:true})).toHaveCount(0);
 await expect(page.getByText('Há um pedido em andamento ou preservado nesta sessão.',{exact:false})).toBeVisible();await page.getByRole('button',{name:'Retomar pedido original',exact:true}).click();await page.getByRole('button',{name:'Recuperar pedido original',exact:true}).click();await expect(page.getByText('Pedido recuperado por replay.',{exact:true})).toBeVisible();
 const current=await f.rpc('get_personal_account_snapshot');expect(current.total_balance_minor).toBe('100000');expect(current.accounts).toHaveLength(2);expect((await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100})).items).toHaveLength(1);
 await expect(page.getByText('Há um pedido em andamento ou preservado nesta sessão.',{exact:false})).toHaveCount(0);expect(await page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
});
