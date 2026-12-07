import {test,expect,type Page} from '@playwright/test';
import {randomUUID,randomBytes} from 'node:crypto';
import {readLocalAuth,createLocalTestUser,type LocalTestUser} from '../../../scripts/local-auth.mjs';
import {verifyExportPackage} from '../../../packages/domain/src/privacy-export';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {connect} from '../../../scripts/local-db.mjs';
import AxeBuilder from '@axe-core/playwright';
test.use({serviceWorkers:'allow'});
async function setup(withHistory=false){
 const auth=await readLocalAuth(),user=await createLocalTestUser(auth);
 const response=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
 if(!response.ok)throw Error('Synthetic authentication failed; body omitted');
 const token=(await response.json()).access_token;
 const r=await fetch(auth.url+'/rest/v1/rpc/complete_personal_onboarding',{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({p_request_id:randomUUID(),p_space_name:'Privacidade fictícia M5',p_timezone:'UTC',p_account_name:'Conta fictícia M5',p_opening_amount_minor:'100000',p_opening_on:'2020-01-01'})});
 if(!r.ok)throw Error('Synthetic onboarding failed; body omitted');
 if(withHistory){
  const context=await r.json(),expected={space_revision:'0',series_revision:null,occurrence_revision:null};
  const args={p_terms:{name:'Recorrência fictícia exportável',direction:'expense',nature:'recurring_bill',payment:{medium:'bank',account_id:context.first_asset_account_id,card_id:null},category_id:null,forecast:{mode:'fixed',amount_minor:'10000'}},p_schedule:{frequency:'monthly',anchor_on:'2030-01-31',starts_on:'2030-02-10',ends_before:null}};
  const invoke=(name:string,body:unknown)=>fetch(auth.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const preview=await invoke('preview_personal_recurrence_command',{p_command:'C01',p_arguments:args,p_expected:expected});if(!preview.ok)throw Error('Synthetic recurrence preview failed; body omitted');
  const created=await invoke('create_personal_recurrence',{p_request_id:randomUUID(),p_expected:expected,p_review:await preview.json(),...args});if(!created.ok)throw Error('Synthetic recurrence failed; body omitted');
 }
 return user;
}
async function login(page:Page,user:LocalTestUser){
 await page.goto('/entrar');await page.getByLabel('E-mail de teste').fill(user.email);
 await page.locator('input[type="password"]').fill(user.password);await page.getByRole('button',{name:'Entrar',exact:true}).click();
 await page.waitForURL('**/app');await expect(page.getByTestId('personal-total')).toBeVisible();
 await page.goto('/app/ajustes');await expect(page.getByRole('heading',{name:'Seus dados e solicitações'})).toBeVisible();
}
test('M5: exportação com reautenticação real, hashes, sem cache financeiro ou escrita automática',async({page})=>{
 const user=await setup(true);await login(page,user);await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.reload();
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
  expect(p.manifest.complete).toBe(true);expect(p.manifest.files.length).toBe(120);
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
test('M5: saída do piloto exige nova autenticação para direitos sem reabrir acesso financeiro',async({page})=>{
 const user=await setup();await login(page,user);const db=await connect();
 try{
  const token=randomBytes(32).toString('hex');await db.query('select private.m5_issue_invitation($1,$2)',[user.email,token]);
  const sid=(await db.query('select id from auth.sessions where user_id=$1 order by created_at desc limit 1',[user.id])).rows[0].id;
  await db.query('begin');try{
   await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[user.id,JSON.stringify({sub:user.id,session_id:sid})]);
   await db.query('select public.accept_local_beta_invitation($1)',[token]);await db.query('commit');
  }catch(e){await db.query('rollback');throw e;}
  await db.query('select private.m5_revoke_participant($1)',[user.id]);await page.reload();
  await expect(page.getByRole('heading',{name:'Não conseguimos consultar seu espaço'})).toBeVisible();
  await page.getByLabel('Senha local para reautenticar').fill(user.password);await page.getByRole('button',{name:'Preparar exportação privada'}).click();
  const downloaded=page.waitForEvent('download');await page.getByRole('link',{name:'Baixar pacote verificado'}).click();
  const d=await downloaded,path=await d.path();try{
   if(!path)throw Error('Synthetic rights download unavailable');
   const packet=JSON.parse(await readFile(path,'utf8'));expect(packet.manifest.actor_id).toBe(user.id);
   await verifyExportPackage(packet,async s=>createHash('sha256').update(s).digest('hex'));
  }finally{await d.delete();}
  await expect(page.getByText('Protocolo:',{exact:false})).toBeVisible();
  await page.getByRole('button',{name:'Tentar novamente',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Não conseguimos consultar seu espaço'})).toBeVisible();
 }finally{await db.query('rollback');await db.end();}
});
test('M5 auditoria: download expirado libera nova decisão explícita, com teclado e sem overflow em 320px',async({page})=>{
 await page.setViewportSize({width:320,height:800});const user=await setup();await login(page,user);const db=await connect();
 try{
  // Actor-scoped synthetic expiry at INSERT, with the real SW/network path.
  // Browser request interception is not reliable for worker-owned WebKit fetches.
  await db.query('create temp table m5_audit_context(id uuid)');
  await db.query("create function pg_temp.m5_audit_expire() returns trigger language plpgsql as $$begin if new.actor_id=tg_argv[0]::uuid then new.expires_at=statement_timestamp()-interval '1 second';end if;return new;end$$");
  const ddl=(await db.query("select format('create trigger m5_audit_expire_download before insert on private.m5_privacy_requests for each row execute function pg_temp.m5_audit_expire(%L)', $1::text) ddl",[user.id])).rows[0].ddl;
  if(typeof ddl!=='string')throw Error('SYNTHETIC_FIXTURE_DDL_INVALID');
  await db.query(ddl);
  await page.getByLabel('Senha local para reautenticar').fill(user.password);
  const prepare=page.getByRole('button',{name:'Preparar exportação privada'});await prepare.focus();await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Protocolo confirmado, mas o arquivo expirou');
  await expect(page.getByLabel('Escopo')).toBeEnabled();await expect(page.getByText('Protocolo:',{exact:false})).toBeVisible();
  expect((await db.query('select count(*)::int n from private.m5_privacy_requests where actor_id=$1',[user.id])).rows[0].n).toBe(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect((await new AxeBuilder({page}).include('[aria-label="Privacidade e dados locais"]').analyze()).violations).toEqual([]);
  await db.query('drop trigger m5_audit_expire_download on private.m5_privacy_requests');
  await page.getByLabel('Senha local para reautenticar').fill(user.password);
  const started=performance.now(),downloaded=page.waitForEvent('download');await prepare.click();
  // Use the same real download/action readiness as the complete export journey,
  // rather than imposing a new five-second bound on all reauth/hash work.
  await page.getByRole('link',{name:'Baixar pacote verificado'}).click();
  const download=await downloaded;try{expect(await download.path()).toBeTruthy();}finally{await download.delete();}
  console.log(JSON.stringify({scenario:'m5_expired_then_explicit_download',elapsed_ms:Math.round(performance.now()-started)}));
  expect((await db.query('select count(*)::int n from private.m5_privacy_requests where actor_id=$1',[user.id])).rows[0].n).toBe(2);
 }finally{await db.query('drop trigger if exists m5_audit_expire_download on private.m5_privacy_requests');await db.end();}
});
