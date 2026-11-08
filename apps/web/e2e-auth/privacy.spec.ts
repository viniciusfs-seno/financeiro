import {test,expect,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {readLocalAuth,createLocalTestUser,type LocalTestUser} from '../../../scripts/local-auth.mjs';
import {verifyExportPackage} from '../../../packages/domain/src/privacy-export';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
test.use({serviceWorkers:'allow'});
async function setup(){
 const auth=await readLocalAuth(),user=await createLocalTestUser(auth);
 const response=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
 if(!response.ok)throw Error('Synthetic authentication failed; body omitted');
 const token=(await response.json()).access_token;
 const r=await fetch(auth.url+'/rest/v1/rpc/complete_personal_onboarding',{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({p_request_id:randomUUID(),p_space_name:'Privacidade fictícia M5',p_timezone:'UTC',p_account_name:'Conta fictícia M5',p_opening_amount_minor:'100000',p_opening_on:'2020-01-01'})});
 if(!r.ok)throw Error('Synthetic onboarding failed; body omitted');return user;
}
async function login(page:Page,user:LocalTestUser){
 await page.goto('/entrar');await page.getByLabel('E-mail de teste').fill(user.email);
 await page.locator('input[type="password"]').fill(user.password);await page.getByRole('button',{name:'Entrar',exact:true}).click();
 await page.waitForURL('**/app');await expect(page.getByTestId('personal-total')).toBeVisible();
 await page.goto('/app/ajustes');await expect(page.getByRole('heading',{name:'Seus dados e solicitações'})).toBeVisible();
}
test('M5: exportação com reautenticação real, hashes, sem cache financeiro ou escrita automática',async({page})=>{
 const user=await setup();await login(page,user);await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.reload();
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await page.getByLabel('Senha local para reautenticar').fill(user.password);
 const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/rpc/get_personal_privacy_package'));
 await page.getByRole('button',{name:'Preparar exportação privada'}).click();
 const r=await response;expect(r.status()).toBe(200);expect(r.headers()['cache-control']).toContain('no-store');
 const downloaded=page.waitForEvent('download');await page.getByRole('link',{name:'Baixar pacote verificado'}).click();
 const d=await downloaded,path=await d.path();if(!path)throw Error('Synthetic download unavailable');
 try{
  const p=JSON.parse(await readFile(path,'utf8'));
  await verifyExportPackage(p,async s=>createHash('sha256').update(s).digest('hex'));
  expect(p.manifest.complete).toBe(true);expect(p.manifest.files.length).toBe(114);
 }finally{await d.delete();} // Synthetic private download is not retained as an Auth artifact.
 const cache=await page.evaluate(async()=>{const urls=[];for(const k of await caches.keys())for(const r of await(await caches.open(k)).keys())urls.push(new URL(r.url).pathname);return urls;});
 expect(cache.some(p=>/privacy|\/rest\/|\/auth\//.test(p))).toBe(false);
 expect(await page.evaluate(()=>Object.keys(localStorage))).toEqual([]);
 await page.goto('/app');await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.000,00');
});
test('M5: simulação informa dependências e não elimina a identidade ou o diário',async({page})=>{
 const user=await setup();await login(page,user);await page.getByLabel('Senha local para reautenticar').fill(user.password);
 await page.getByRole('button',{name:'Simular consequências da exclusão'}).click();
 await expect(page.getByText('Simulação concluída. Nenhum dado ou identidade foi eliminado.',{exact:true})).toBeVisible();
 await page.getByText('Registros abrangidos pela simulação',{exact:true}).click();await expect(page.locator('pre')).toContainText('public.journal_entries');
 await page.goto('/app');await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.000,00');
});
