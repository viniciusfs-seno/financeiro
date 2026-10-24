import { test,expect,type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { readLocalAuth,createLocalTestUser,type LocalTestUser } from '../../../scripts/local-auth.mjs';
let auth: Awaited<ReturnType<typeof readLocalAuth>>;
const pageErrors=new WeakMap<Page,string[]>();
test.beforeAll(async()=>{auth=await readLocalAuth();});
test.beforeEach(async({page})=>{pageErrors.set(page,[]);page.on('pageerror',error=>{
 const safe=(error.name+': '+error.message).replace(/\b(?:eyJ|sb_)[A-Za-z0-9_.-]+/g,'[credencial omitida]').replace(/Bearer\s+\S+/gi,'Bearer [omitido]').replace(/https?:\/\/\S+/g,'[URL omitida]').slice(0,200);
 pageErrors.get(page)?.push(safe);
 console.log('S2 browser exception (sanitized):',safe);
});});
test.afterEach(async({page})=>{expect(pageErrors.get(page),'Sem exceções de execução no navegador; mensagens sanitizadas').toEqual([]);});
async function api(user:LocalTestUser,method:string,body:unknown) {
 const login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
 if(!login.ok)throw Error('Fixture Auth indisponível; corpo omitido');
 const token=(await login.json()).access_token;
 const response=await fetch(auth.url+'/rest/v1/rpc/'+method,{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok)throw Error(`Fixture RPC ${method}: HTTP ${response.status}; corpo omitido`);return response.json();
}
async function login(page:Page,user:LocalTestUser,expected='R$ 1.000,00') {
 await page.goto('/entrar');await page.getByLabel('E-mail de teste').fill(user.email);await page.getByLabel('Senha local').fill(user.password);
 await page.getByRole('button',{name:'Entrar',exact:true}).click();await page.waitForURL('**/app');await expect(page.getByTestId('personal-total')).toHaveText(expected);
 // Follow the real SPA link: a hard navigation here tears down the Panorama
 // while its reads are starting, producing WebKit access-control pageerrors.
 // Direct document loading remains covered by the reload later in this suite.
 const documentStart=await page.evaluate(()=>performance.timeOrigin);
 const navigation=(page.viewportSize()?.width??1440)<768?'Navegação no celular':'Navegação principal';
 await page.getByRole('navigation',{name:navigation}).getByRole('link',{name:'Cartões',exact:true}).click();
 await expect(page).toHaveURL(/\/app\/cartoes$/);
 expect(await page.evaluate(()=>performance.timeOrigin)).toBe(documentStart);
 await expect(page.getByRole('button',{name:'Adicionar cartão',exact:true})).toBeVisible();
}
async function reviewAndConfirm(page:Page) {
 const amount=page.getByLabel('Valor em reais',{exact:true});
 if(await amount.count())await expect(amount,'Valor digitado permanece até a revisão').not.toHaveValue('');
 await page.getByRole('button',{name:'Revisar operação',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Efeitos validados pelo banco',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Confirmar registro',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Registro confirmado.',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Conferir registros',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Adicionar cartão',exact:true})).toBeVisible();
}
async function fillMoney(page:Page,value:string) {
 const field=page.getByLabel('Valor em reais',{exact:true});const original=await field.elementHandle();
 await field.fill(value);
 try {await expect(field,'O valor preenchido permanece no formulário').toHaveValue(value);}
 catch(error) {
  console.log('S2 field lifecycle (no financial content):',await original?.evaluate(node=>({connected:node.isConnected,valueLength:(node as HTMLInputElement).value.length,defaultLength:(node as HTMLInputElement).defaultValue.length})));
  throw error;
 }
}
async function accessible(page:Page) {
 const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
 expect(violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}
async function capture(page:Page,name:string,width:number) {
 if(test.info().project.name!=='chromium')return;
 const path=resolve('docs/evidencias/s2');await mkdir(path,{recursive:true});await page.screenshot({path:resolve(path,`${name}-${width}.png`),fullPage:false});
}
for(const width of [390,1440])test(`S2: cartão, parcelas, pagamento, estorno, correção e privacidade ${width}px`,async({page})=>{
 const user=await createLocalTestUser(auth);
 await api(user,'complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Espaço fictício S2',p_timezone:'America/Sao_Paulo',p_account_name:'Conta Aurora fictícia',p_opening_amount_minor:'100000',p_opening_on:'2020-01-02'});
 await page.setViewportSize({width,height:900});await login(page,user);
 await accessible(page);await page.getByRole('button',{name:'Adicionar cartão',exact:true}).click();
 await page.getByLabel('Nome do cartão',{exact:true}).fill('Cartão Horizonte fictício');await reviewAndConfirm(page);
 await page.getByRole('button',{name:'Abrir Cartão Horizonte fictício',exact:true}).click();
 let dropped=false;
 if(width===390)await page.route('**/rest/v1/rpc/mutate_personal_card',async route=>{
  if(!dropped&&route.request().postDataJSON().p_action==='purchase') {
   dropped=true;const response=await route.fetch();expect(response.status(),'A primeira escrita confirmou no banco antes de perder a resposta').toBe(200);
   await route.abort('connectionfailed');
  } else await route.continue();
 });
 await page.getByRole('button',{name:'Nova compra',exact:true}).click();
 await page.getByLabel('Valor em reais',{exact:true}).fill('600,00');await page.getByLabel('Descrição (opcional)',{exact:true}).fill('Compra parcelada fictícia');await page.getByLabel('Parcelas',{exact:true}).fill('3');
 await page.getByRole('button',{name:'Revisar operação',exact:true}).click();await expect(page.getByRole('heading',{name:'Efeitos validados pelo banco',exact:true})).toBeVisible();
 await capture(page,'revisao-compra',width);await accessible(page);
 await page.getByRole('button',{name:'Confirmar registro',exact:true}).click();await expect(page.getByRole('heading',{name:'Registro confirmado.',exact:true})).toBeVisible();await page.getByRole('button',{name:'Conferir registros',exact:true}).click();
 if(width===390)expect(dropped).toBe(true);
 await expect(page.getByRole('button',{name:/Pagar fatura de/})).toHaveCount(3);
 await capture(page,'cartoes',width);await accessible(page);
 await page.getByRole('button',{name:/Pagar fatura de/}).first().click();await fillMoney(page,'100,00');await reviewAndConfirm(page);
 const first=await api(user,'get_personal_cards',{});expect(first.cash_minor).toBe('90000');expect(first.cards[0].agenda.net_liability_minor).toBe('50000');
 await page.getByRole('button',{name:'Registrar estorno',exact:true}).click();await page.getByLabel('Valor em reais',{exact:true}).fill('50,00');await page.getByLabel('Descrição / motivo',{exact:true}).fill('Devolução parcial fictícia');await reviewAndConfirm(page);
 const second=await api(user,'get_personal_cards',{});expect(second.cash_minor).toBe('90000');expect(second.cards[0].agenda.net_liability_minor).toBe('45000');
 const row=page.locator('.card-history > li').filter({has:page.getByText('Compra parcelada fictícia',{exact:true})});
 await row.getByRole('button',{name:'Corrigir registro',exact:true}).click();await page.getByLabel('Valor em reais',{exact:true}).fill('500,00');await page.getByLabel('Motivo da alteração',{exact:true}).fill('Corrigir total digitado fictício');
 await page.getByRole('button',{name:'Revisar operação',exact:true}).click();await expect(page.getByRole('heading',{name:'Efeitos validados pelo banco',exact:true})).toBeVisible();await capture(page,'revisao-correcao',width);
 await page.getByRole('button',{name:'Confirmar registro',exact:true}).click();await expect(page.getByRole('heading',{name:'Registro confirmado.',exact:true})).toBeVisible();await page.getByRole('button',{name:'Conferir registros',exact:true}).click();
 const final=await api(user,'get_personal_cards',{});expect(final.cash_minor).toBe('90000');expect(final.cards[0].agenda.net_liability_minor).toBe('35000');
 await page.getByRole('button',{name:'Ativar tema escuro',exact:true}).click();await accessible(page);await capture(page,'cartoes-escuro',width);
 await page.getByRole('button',{name:'Ocultar valores',exact:true}).click();await expect(page.locator('.cards-section .money').filter({hasText:'R$'})).toHaveCount(0);await capture(page,'cartoes-discreto',width);
 await page.reload();await expect(page.getByRole('button',{name:'Adicionar cartão',exact:true})).toBeVisible();await accessible(page);
});

test('S2: corrigir compra paga gera crédito; cancelar pagamento e corrigir estorno preservam caixa',async({page})=>{
 const user=await createLocalTestUser(auth);
 const bootstrap=await api(user,'complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Espaço fictício de correções',p_timezone:'America/Sao_Paulo',p_account_name:'Conta Aurora fictícia',p_opening_amount_minor:'100000',p_opening_on:'2020-01-02'});
 const snapshot=await api(user,'get_personal_account_snapshot',{});
 const c=await api(user,'mutate_personal_card',{p_request_id:randomUUID(),p_card_id:null,p_expected_revision:'0',p_action:'create',p_data:{name:'Cartão Crédito fictício',closing_day:10,due_day:17}});
 await api(user,'mutate_personal_card',{p_request_id:randomUUID(),p_card_id:c.card_id,p_expected_revision:'1',p_action:'purchase',p_data:{amount_minor:'30000',effective_on:snapshot.as_of,description:'Compra para correção fictícia'}});
 const invoice=(await api(user,'get_personal_cards',{})).cards[0].agenda.invoices[0].id;
 await api(user,'mutate_personal_card',{p_request_id:randomUUID(),p_card_id:c.card_id,p_expected_revision:'2',p_action:'payment',p_data:{amount_minor:'15000',effective_on:snapshot.as_of,description:'Pagamento real fictício',invoice_id:invoice,account_id:bootstrap.first_asset_account_id}});
 const category=await api(user,'create_personal_category',{p_request_id:randomUUID(),p_kind:'expense',p_name:'Categoria cartão fictícia'});
 await page.setViewportSize({width:1440,height:900});await login(page,user,'R$ 850,00');await page.getByRole('button',{name:'Abrir Cartão Crédito fictício',exact:true}).click();
 await page.locator('.card-history > li').filter({has:page.getByText('Compra para correção fictícia',{exact:true})}).getByRole('button',{name:'Corrigir registro',exact:true}).click();
 await page.getByLabel('Valor em reais',{exact:true}).fill('100,00');await page.getByLabel('Motivo da alteração',{exact:true}).fill('Corrigir valor fictício');await reviewAndConfirm(page);
 const credit=await api(user,'get_personal_cards',{});expect(credit.cash_minor).toBe('85000');expect(credit.cards[0].credit_minor).toBe('5000');
 await accessible(page);await capture(page,'credito-correcao',1440);
 await page.locator('.card-history > li').filter({has:page.getByText('Pagamento real fictício',{exact:true})}).getByRole('button',{name:'Corrigir registro',exact:true}).click();
 await page.getByLabel('Cancelar sem substituto').check();await page.getByLabel('Motivo da alteração',{exact:true}).fill('Cancelar pagamento cadastrado errado');await reviewAndConfirm(page);
 const canceled=await api(user,'get_personal_cards',{});expect(canceled.cash_minor).toBe('100000');expect(canceled.cards[0].agenda.net_liability_minor).toBe('10000');
 await page.getByRole('button',{name:'Registrar estorno',exact:true}).click();await page.getByLabel('Valor em reais',{exact:true}).fill('25,00');await page.getByLabel('Descrição / motivo',{exact:true}).fill('Estorno digitado fictício');await reviewAndConfirm(page);
 await page.locator('.card-history > li').filter({has:page.getByText('Estorno digitado fictício',{exact:true})}).getByRole('button',{name:'Corrigir registro',exact:true}).click();
 await page.getByLabel('Valor em reais',{exact:true}).fill('20,00');await page.getByLabel('Motivo da alteração',{exact:true}).fill('Corrigir estorno digitado');await reviewAndConfirm(page);
 const final=await api(user,'get_personal_cards',{});expect(final.cash_minor).toBe('100000');expect(final.cards[0].agenda.net_liability_minor).toBe('8000');
 await page.getByRole('button',{name:'Classificar compra',exact:true}).click();await page.getByRole('combobox',{name:'Categoria (opcional)',exact:true}).selectOption(category.category_id);
 await page.getByLabel('Motivo da alteração',{exact:true}).fill('Classificação fictícia');await reviewAndConfirm(page);
 await api(user,'archive_personal_category',{p_request_id:randomUUID(),p_category_id:category.category_id});
 await page.reload();await expect(page.getByRole('button',{name:'Nova compra',exact:true})).toBeVisible();
 await expect(page.locator('.card-history')).toContainText('Categoria cartão fictícia');
});
