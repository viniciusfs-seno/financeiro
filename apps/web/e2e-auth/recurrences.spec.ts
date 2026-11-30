import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import {readLocalAuth,createLocalTestUser,type LocalTestUser} from '../../../scripts/local-auth.mjs';
import {observeC05,finishC05,checkpointC05} from './c05-diagnostic';
import {forceReload} from './navigation';
let auth:Awaited<ReturnType<typeof readLocalAuth>>;
test.beforeAll(async()=>{auth=await readLocalAuth();});
test.afterEach(async({page},info)=>{await finishC05(page,info.status!==info.expectedStatus);});
async function ready(){const user=await createLocalTestUser(auth);const r=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});if(!r.ok)throw Error('Fixture Auth indisponível; corpo omitido');const token=(await r.json()).access_token;
 async function rpc(method:string,body:unknown){const v=await fetch(auth.url+'/rest/v1/rpc/'+method,{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!v.ok){const error=await v.json();throw Error(`Fixture ${method}: ${v.status}, code ${error.code}; corpo omitido`);}return v.json();}
 const b=await rpc('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'M2 fictício',p_timezone:'UTC',p_account_name:'Conta fictícia M2',p_opening_amount_minor:'100000',p_opening_on:'2020-01-01'});const snapshot=await rpc('get_personal_account_snapshot',{});
 return{user,rpc,b,day:snapshot.as_of as string};}
type Fixture=Awaited<ReturnType<typeof ready>>;
async function login(page:Page,user:LocalTestUser){await page.goto('/entrar');await page.getByLabel('E-mail de teste').fill(user.email);await page.getByLabel('Senha local').fill(user.password);await page.getByRole('button',{name:'Entrar',exact:true}).click();await page.waitForURL('**/app');await expect(page.getByTestId('personal-total')).toBeVisible();}
async function confirmed(page:Page){await page.getByRole('button',{name:'Consultar prévia',exact:true}).click();await expect(page.getByRole('heading',{name:'Confira a prévia.',exact:true})).toBeVisible();await page.getByRole('button',{name:'Confirmar decisão',exact:true}).click();await expect(page.getByRole('heading',{name:'Decisão confirmada.',exact:true})).toBeVisible();await page.getByRole('button',{name:'Conferir recorrências',exact:true}).click();}
async function createUI(page:Page,name:string){await page.goto('/app/recorrencias');await page.getByRole('button',{name:'Criar recorrência',exact:true}).click();await page.getByLabel('Nome',{exact:true}).fill(name);await confirmed(page);await expect(page.getByRole('button',{name:'Abrir '+name,exact:true})).toBeVisible();}
async function openFirst(page:Page){await page.goto('/app/recorrencias/calendario');await page.getByRole('button',{name:/^Abrir ocorrência de/}).first().click();await expect(page.getByRole('button',{name:'Atualizar ocorrência',exact:true})).toBeVisible();}
async function action(page:Page,name:string,due?:string,check?:RegExp){await page.getByRole('button',{name,exact:true}).click();if(due)await page.getByLabel('Novo valor devido confirmado (R$)',{exact:true}).fill(due);if(check)await page.getByRole('checkbox',{name:check}).check();await page.getByLabel('Motivo da decisão').fill('Decisão explícita fictícia M2');await confirmed(page);}
async function confirmDue(page:Page,due:string){
 await test.step('C06: abrir o formulário correto da ocorrência antes de confirmar D',async()=>{
  try{
   await checkpointC05(page,'before-c06');
   expect(await page.evaluate(()=>location.pathname==='/app/recorrencias/calendario')).toBe(true);
   const button=page.getByRole('button',{name:'Confirmar devido',exact:true});
   await expect(button).toBeVisible();
   await expect(page.getByRole('dialog')).toHaveCount(0);
   await button.click();
   const dialog=page.getByRole('dialog',{name:'Confirmar devido',exact:true});
   await expect(dialog).toBeVisible();
   await expect(dialog.getByRole('heading',{name:'Confirmar devido',exact:true})).toBeFocused();
   const input=dialog.getByLabel('Novo valor devido confirmado (R$)',{exact:true});
   await expect(input).toBeVisible();await expect(input).toBeEnabled();
   await checkpointC05(page,'after-c06');
   await input.fill(due);
  }catch(error){await checkpointC05(page,'c06-open-failed',true);throw error;}
 });
 await page.getByRole('dialog',{name:'Confirmar devido',exact:true}).getByLabel('Motivo da decisão').fill('Decisão explícita fictícia M2');
 await confirmed(page);
}
async function bank(f:Fixture,amount:string,description:string){return f.rpc('post_personal_movement',{p_request_id:randomUUID(),p_kind:'expense',p_account_id:f.b.first_asset_account_id,p_destination_account_id:null,p_amount_minor:amount,p_effective_on:f.day,p_description:description,p_category_id:null});}
async function allocate(page:Page,description:string){await page.getByRole('button',{name:'Associar evidências',exact:true}).click();await page.getByRole('checkbox',{name:new RegExp(description)}).check();await page.getByLabel('Motivo da decisão').fill('Associação explícita fictícia M2');await confirmed(page);}
async function current(f:Fixture){const list=await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100});const s=list.items[0];return{list,s,key:{series_id:s.id,segment_id:s.segments[0].id,ordinal:'0'}};}
async function operate(f:Fixture,command:string,method:string,args:Record<string,unknown>){const list=await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100});const key=args.p_key as {series_id:string}|undefined,s=list.items.find((v:{id:string})=>v.id===(key?.series_id??args.p_series_id)),o=key?await f.rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null}):null,expected={space_revision:list.space_revision,series_revision:s?.revision??null,occurrence_revision:o?.revisions.occurrence??null};const review=await f.rpc('preview_personal_recurrence_command',{p_command:command,p_arguments:args,p_expected:expected});return f.rpc(method,{p_request_id:randomUUID(),p_expected:expected,p_review:review,...args});}
async function accessible(page:Page){const a=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(a.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))).toEqual([]);const geometry=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].flatMap(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&r.right>innerWidth+.5&&s.visibility!=='hidden'?[{tag:e.tagName,classes:typeof e.className==='string'?e.className:'svg',right:Math.round(r.right),width:Math.round(r.width),font:s.fontSize,whiteSpace:s.whiteSpace}]:[];}).slice(-15)}));expect(geometry.width<=geometry.viewport,JSON.stringify(geometry)).toBe(true);}

test('M2: criação, devido, evidência parcial, abatimento, liberação, dispensa e reabertura',async({page})=>{
 const f=await ready();await login(page,f.user);await createUI(page,'Assinatura fictícia M2');await openFirst(page);await action(page,'Confirmar devido','100,00');
 await bank(f,'4000','Pagamento parcial fictício M2');await allocate(page,'Pagamento parcial fictício M2');await expect(page.getByText('Atendimento parcial',{exact:true}).filter({visible:true})).toBeVisible();
 await action(page,'Registrar abatimento','40,00',/O fornecedor reduziu/);await expect(page.getByText('Integralmente atendida',{exact:true}).filter({visible:true})).toBeVisible();
 await action(page,'Liberar associação',undefined,/Liberar/);await action(page,'Registrar dispensa',undefined,/O fornecedor concedeu/);await expect(page.getByText('Dispensada',{exact:true}).filter({visible:true})).toBeVisible();await action(page,'Reabrir dispensa');await expect(page.getByText('Aguardando confirmação',{exact:true}).filter({visible:true})).toBeVisible();
 const {key}=await current(f),o=await f.rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null});expect(o.due).toEqual({mode:'unknown',amount_minor:null});expect(o.attendance.state).not.toBe('attended');expect((await f.rpc('get_personal_account_snapshot',{})).total_balance_minor).toBe('96000');
 await action(page,'Confirmar devido','100,00');await bank(f,'6000','Complemento fictício M2');await page.getByRole('button',{name:'Associar evidências',exact:true}).click();await page.getByRole('checkbox',{name:/Pagamento parcial fictício M2/}).check();await page.getByRole('checkbox',{name:/Complemento fictício M2/}).check();await page.getByLabel('Motivo da decisão').fill('Duas origens explícitas para a mesma ocorrência');await confirmed(page);await expect(page.getByText('Integralmente atendida',{exact:true}).filter({visible:true})).toBeVisible();expect((await f.rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null})).evidence.length).toBe(2);expect((await f.rpc('get_personal_account_snapshot',{})).total_balance_minor).toBe('90000');
 await page.getByRole('button',{name:'Ver recibo desta decisão'}).first().click();await expect(page.getByRole('heading',{name:'Recibo histórico, não posição financeira atual'})).toBeVisible();await accessible(page);
});
test('M2: perda de resposta após COMMIT preserva pedido entre rotas e recupera por replay',async({page})=>{
 const f=await ready();await login(page,f.user);let intercepted=false,denied=false;let original:string|null=null,deniedPayload:string|null=null;let replay:string|null=null;
 await page.route('**/rpc/create_personal_recurrence',async route=>{if(!intercepted){intercepted=true;original=route.request().postData();await route.fetch();await route.abort('failed');}else if(!denied){denied=true;deniedPayload=route.request().postData();await route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({code:'42501',message:'S4_RESOURCE_NOT_AVAILABLE',details:null,hint:null})});}else{replay=route.request().postData();await route.continue();}});
 await page.goto('/app/recorrencias');await page.getByRole('button',{name:'Criar recorrência',exact:true}).click();await page.getByLabel('Nome',{exact:true}).fill('Pedido recuperável M2');await page.getByRole('button',{name:'Consultar prévia',exact:true}).click();await page.getByRole('button',{name:'Confirmar decisão',exact:true}).click();await expect(page.getByRole('button',{name:'Recuperar pedido original',exact:true})).toBeVisible();await page.getByRole('button',{name:'Minimizar e consultar registros'}).click();
 // SPA navigation must preserve the session-bound host, unlike a page reload.
 await page.getByRole('link',{name:'Central de vencimentos',exact:true}).click();await page.getByRole('button',{name:'Retomar pedido original'}).click();await page.getByRole('button',{name:'Recuperar pedido original',exact:true}).click();await expect(page.getByRole('alert')).toContainText('resultado do pedido anterior');await expect(page.getByRole('button',{name:'Voltar aos campos'})).toHaveCount(0);await page.getByRole('button',{name:'Recuperar pedido original',exact:true}).click();await expect(page.getByText('Pedido recuperado por replay.',{exact:true})).toBeVisible();expect(replay===original&&deniedPayload===original).toBe(true);await page.getByRole('button',{name:'Conferir recorrências'}).click();expect((await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100})).items.length).toBe(1);
});
test('M2: revisão obsoleta exige nova prévia e nova confirmação',async({page})=>{
 const f=await ready();await login(page,f.user);await createUI(page,'Revisão fictícia M2');await openFirst(page);await page.getByRole('button',{name:'Confirmar devido',exact:true}).click();await page.getByLabel('Novo valor devido confirmado (R$)').fill('100,00');await page.getByLabel('Motivo da decisão').fill('Revisão inicial fictícia');await page.getByRole('button',{name:'Consultar prévia',exact:true}).click();
 const {key}=await current(f);await operate(f,'C05','reschedule_personal_recurrence_occurrence',{p_key:key,p_adjusted_on:f.day,p_reason:'Outra sessão fictícia'});
 await page.getByRole('button',{name:'Confirmar decisão',exact:true}).click();await expect(page.getByRole('button',{name:'Atualizar prévia e revisar'})).toBeVisible();await expect(page.getByRole('button',{name:'Confirmar decisão',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Atualizar prévia e revisar'}).click();await page.getByRole('button',{name:'Confirmar decisão',exact:true}).click();await expect(page.getByRole('heading',{name:'Decisão confirmada.',exact:true})).toBeVisible();await page.getByRole('button',{name:'Conferir recorrências'}).click();expect((await f.rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null})).due.amount_minor).toBe('10000');
});
test('M2: ação rápida mobile, central, teclado e isolamento de sessão',async({page})=>{
 const f=await ready();await login(page,f.user);await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Ações rápidas',exact:true}).focus();await page.keyboard.press('Enter');await expect(page.getByRole('navigation',{name:'Ações rápidas no celular'})).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Ações rápidas',exact:true})).toBeFocused();await page.getByRole('button',{name:'Ações rápidas',exact:true}).click();await page.getByRole('navigation',{name:'Ações rápidas no celular'}).getByRole('button',{name:'Criar recorrência',exact:true}).click();await expect(page.getByRole('heading',{name:'Nova recorrência',exact:true})).toBeFocused();await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Ações rápidas',exact:true})).toBeFocused();await createUI(page,'Só proprietário A M2');await page.goto('/app/vencimentos');await expect(page.getByRole('heading',{name:'Central de vencimentos'})).toBeVisible();await accessible(page);await page.setViewportSize({width:1440,height:900});await accessible(page);
 await page.getByRole('button',{name:'Sair desta sessão',exact:true}).click();const b=await ready();await login(page,b.user);await page.goto('/app/recorrencias');await expect(page.getByRole('heading',{name:'Um compromisso de cada vez.'})).toBeVisible();await expect(page.getByText('Só proprietário A M2',{exact:true})).toHaveCount(0);
});

test('M2: correção financeira invalida evidência e exige substituto escolhido explicitamente',async({page},testInfo)=>{
 await observeC05(page,testInfo,'C06');
 const f=await ready();await login(page,f.user);await createUI(page,'Correção explícita M2');await openFirst(page);await confirmDue(page,'100,00');const fact=await bank(f,'4000','Original corrigível M2');await allocate(page,'Original corrigível M2');
 await f.rpc('correct_personal_movement',{p_request_id:randomUUID(),p_entry_id:fact.entry_id,p_reason:'Correção fictícia',p_replacement:{version:1,kind:'expense',account_id:f.b.first_asset_account_id,destination_account_id:null,amount_minor:'3000',effective_on:f.day,description:'Substituto legítimo M2',category_id:null}});
 await page.getByRole('button',{name:'Atualizar ocorrência'}).click();await expect(page.getByText('Necessita revisão',{exact:true}).first()).toBeVisible();await page.getByRole('button',{name:'Reassociar substituto',exact:true}).click();await page.getByLabel('Associação anterior a substituir').selectOption({index:1});await page.getByRole('checkbox',{name:/Substituto legítimo M2/}).check();await page.getByLabel('Motivo da decisão').fill('Descendente explicitamente escolhido');await confirmed(page);await expect(page.getByText('Atendimento parcial',{exact:true}).filter({visible:true})).toBeVisible();const{key}=await current(f),o=await f.rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null});expect(o.attendance.gross_effective_minor).toBe('3000');expect((await f.rpc('get_personal_account_snapshot',{})).total_balance_minor).toBe('97000');
});
test('M2: compra, refund real e encerramento LF-02 com prova selecionada',async({page},testInfo)=>{
 await observeC05(page,testInfo,'C06');
 const f=await ready(),card=await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:null,p_expected_revision:'0',p_action:'create',p_data:{name:'Cartão fictício M2',closing_day:10,due_day:17}});
 const previousDay=new Date(f.day+'T00:00:00Z');previousDay.setUTCDate(previousDay.getUTCDate()-1);
 await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card.card_id,p_expected_revision:'1',p_action:'purchase',p_data:{amount_minor:'1000',effective_on:previousDay.toISOString().slice(0,10),description:'Compra fora do período escolhido M2'}});
 const buy=await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card.card_id,p_expected_revision:'2',p_action:'purchase',p_data:{amount_minor:'10000',effective_on:f.day,description:'Compra assinatura M2'}});
 await operate(f,'C01','create_personal_recurrence',{p_terms:{name:'Assinatura cartão M2',direction:'expense',nature:'subscription',forecast:{mode:'fixed',amount_minor:'10000'},payment:{medium:'card',account_id:null,card_id:card.card_id},category_id:null},p_schedule:{frequency:'monthly',anchor_on:f.day,starts_on:f.day,ends_before:null}});
 await login(page,f.user);await openFirst(page);
 await test.step('Abrir o diálogo C06 da ocorrência de cartão antes de confirmar o devido',async()=>{
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Confirmar devido',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Confirmar devido',exact:true});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading',{name:'Confirmar devido',exact:true})).toBeFocused();
  await expect(dialog.getByLabel('Novo valor devido confirmado (R$)',{exact:true})).toBeVisible();
  await dialog.getByLabel('Novo valor devido confirmado (R$)',{exact:true}).fill('100,00');
  await dialog.getByLabel('Motivo da decisão').fill('Decisão explícita fictícia M2');
  await confirmed(page);
 });
 await page.getByRole('button',{name:'Associar evidências',exact:true}).click();await page.getByLabel('Registros desde').fill(f.day);await page.getByRole('button',{name:'Buscar evidências',exact:true}).click();
 await expect(page.getByRole('checkbox',{name:/Compra assinatura M2/})).toBeVisible();await expect(page.getByRole('checkbox',{name:/Compra fora do período escolhido M2/})).toHaveCount(0);
 await page.getByRole('checkbox',{name:/Compra assinatura M2/}).check();await page.getByLabel('Motivo da decisão').fill('Associação no intervalo explícito');await confirmed(page);
 const refund=await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card.card_id,p_expected_revision:'3',p_action:'refund',p_data:{purchase_root_id:buy.transaction_id,amount_minor:'10000',effective_on:f.day,description:'Devolução real fictícia M2'}});
 await page.getByRole('button',{name:'Atualizar ocorrência'}).click();await page.getByRole('button',{name:'Encerrar por estorno integral',exact:true}).click();await page.getByRole('checkbox',{name:/Estorno de/}).check();await page.getByRole('checkbox',{name:/Confirmei que os estornos/}).check();await page.getByLabel('Motivo da decisão').fill('Fornecedor encerrou obrigação fictícia');await confirmed(page);await expect(page.getByText('Encerrada por estorno integral',{exact:true}).filter({visible:true})).toBeVisible();expect((await f.rpc('get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
 await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card.card_id,p_expected_revision:'4',p_action:'correct',p_data:{transaction_id:refund.transaction_id,reason:'Estorno era um erro fictício',replacement:null}});await page.getByRole('button',{name:'Atualizar ocorrência'}).click();await expect(page.getByText('Necessita revisão',{exact:true}).filter({visible:true})).toBeVisible();await expect(page.getByText('Encerrada por estorno integral',{exact:true}).filter({visible:true})).toHaveCount(0);
});
test('M2: Reagendar mantém o alvo do clique quando o lembrete termina de carregar', async ({page}) => {
 const f = await ready();
 await operate(f, 'C01', 'create_personal_recurrence', {
  p_terms: {name:'Calendário C05', direction:'expense', nature:'subscription', forecast:{mode:'fixed', amount_minor:'0'}, payment:{medium:'bank', account_id:null, card_id:null}, category_id:null},
  p_schedule: {frequency:'monthly', anchor_on:'2028-01-31', starts_on:'2028-01-31', ends_before:'2028-04-01'},
 });
 await login(page, f.user);
 await page.goto('/app/recorrencias/calendario');
 await page.getByLabel('Início do intervalo').fill('2028-01-01');
 await page.getByLabel('Fim exclusivo do intervalo').fill('2028-04-01');
 await page.getByRole('button', {name:'Consultar período', exact:true}).click();

 let release!: () => void;
 const reminderGate = new Promise<void>(resolve => { release = resolve; });
 await page.route('**/rest/v1/rpc/get_personal_central_reminder', async route => {
  await reminderGate;
  await route.continue().catch(() => { throw Error('Não foi possível liberar a leitura do lembrete'); });
 }, {times:1});

 try {
  await page.getByRole('button', {name:'Abrir ocorrência de 29/02/2028', exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Consultando lembrete interno…'})).toBeVisible();
  const reschedule = page.getByRole('button', {name:'Reagendar', exact:true});
  await reschedule.scrollIntoViewIfNeeded();
  const box = await reschedule.boundingBox();
  if (!box) throw Error('Botão Reagendar sem área de clique');
  const point = {x:box.x + box.width / 2, y:box.y + box.height / 2};
  const hitsButton = () => reschedule.evaluate((button, {x,y}) => button.contains(document.elementFromPoint(x,y)), point);
  expect(await hitsButton()).toBe(true);

  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  try {
   release();
   await expect(page.getByRole('complementary', {name:'Lembrete interno', exact:true})).toBeVisible();
   expect(await hitsButton(), 'O lembrete não deve mover Reagendar para fora do ponto pressionado').toBe(true);
  } finally {
   await page.mouse.up();
  }
  const dialog = page.getByRole('dialog', {name:'Reagendar', exact:true});
  await expect(dialog.getByLabel('Nova data ajustada', {exact:true})).toBeVisible();
 } finally {
  release();
 }
});

test('M2: calendário bissexto, reagendamento sem duplicação e condições individuais preservam natureza',async({page},testInfo)=>{
 await observeC05(page,testInfo);
 const f=await ready();
 await test.step('Preparar a série mensal com âncora em 31 de janeiro',async()=>{
  await operate(f,'C01','create_personal_recurrence',{p_terms:{name:'Calendário civil M2',direction:'expense',nature:'subscription',forecast:{mode:'fixed',amount_minor:'0'},payment:{medium:'bank',account_id:null,card_id:null},category_id:null},p_schedule:{frequency:'monthly',anchor_on:'2028-01-31',starts_on:'2028-01-31',ends_before:'2028-04-01'}});
  await login(page,f.user);
 });
 await test.step('Consultar três ocorrências e abrir a nominal de 29 de fevereiro',async()=>{
  await page.goto('/app/recorrencias/calendario');
  await page.getByLabel('Início do intervalo').fill('2028-01-01');
  await page.getByLabel('Fim exclusivo do intervalo').fill('2028-04-01');
  await page.getByRole('button',{name:'Consultar período',exact:true}).click();
  await expect(page.getByRole('button',{name:/^Abrir ocorrência de/})).toHaveCount(3);
  await page.getByRole('button',{name:'Abrir ocorrência de 29/02/2028',exact:true}).click();
  await expect(page.getByText('Nominal 29/02/2028 · ajustada 29/02/2028 · UTC',{exact:true})).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
 });
 await test.step('Abrir C05 sem trocar a ocorrência selecionada',async()=>{
  await page.getByRole('button',{name:'Reagendar',exact:true}).click();
  await expect(page.getByText('Nominal 29/02/2028 · ajustada 29/02/2028 · UTC',{exact:true})).toBeVisible();
  const dialog=page.getByRole('dialog',{name:'Reagendar',exact:true});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading',{name:'Reagendar',exact:true})).toBeVisible();
  await expect(dialog.getByLabel('Nova data ajustada',{exact:true})).toBeVisible();
  await dialog.getByLabel('Nova data ajustada',{exact:true}).fill('2028-03-02');
  await dialog.getByLabel('Motivo da decisão').fill('Reagendamento explícito fictício');
  await confirmed(page);
 });
 await test.step('Revisar condições individuais preservando direção e natureza',async()=>{
  await page.getByRole('button',{name:'Revisar condições individuais',exact:true}).click();
  await expect(page.getByRole('combobox',{name:'Direção',exact:true})).toBeDisabled();
  await expect(page.getByRole('combobox',{name:'Natureza',exact:true})).toBeDisabled();
  await page.getByLabel('Nome',{exact:true}).fill('Fevereiro ajustado M2');
  await page.getByLabel('Motivo da decisão').fill('Condições individuais fictícias');
  await confirmed(page);
 });
 await test.step('Conferir as três identidades no calendário e a acessibilidade',async()=>{
  await page.getByRole('button',{name:'Voltar à área',exact:true}).click();
  await expect(page.getByRole('button',{name:/^Abrir ocorrência de/})).toHaveCount(3);
  await expect(page.getByRole('button',{name:'Abrir ocorrência de 02/03/2028',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Abrir ocorrência de 31/03/2028',exact:true})).toBeVisible();
  await accessible(page);
 });
});

test('M2: revisão prospectiva, pausa/retomada, substituição e cancelamento preservam protegida',async({page},testInfo)=>{
 await observeC05(page,testInfo,'C06');
 const f=await ready();
 await login(page,f.user);
 await createUI(page,'Série versionada M2');
 await openFirst(page);
 await confirmDue(page,'100,00');
 const before=await current(f);
 await page.goto('/app/recorrencias');
 await page.getByRole('button',{name:'Abrir Série versionada M2',exact:true}).click();
 async function selectFuture(){const select=page.getByLabel('Escolher uma data nominal');await expect(select.locator('option').nth(2)).toBeAttached();await select.selectOption({index:2});}
 await page.getByRole('button',{name:'Revisar série',exact:true}).click();await selectFuture();await expect(page.getByRole('combobox',{name:'Direção',exact:true})).toBeDisabled();await page.getByRole('combobox',{name:'Natureza',exact:true}).selectOption('subscription');await page.getByLabel('Motivo da decisão').fill('Classificação prospectiva fictícia');await confirmed(page);
 for(const action of ['pause','resume']){await page.getByRole('button',{name:'Pausar, retomar ou cancelar',exact:true}).click();await selectFuture();await page.getByLabel('Ação na série').selectOption(action);await page.getByLabel('Motivo da decisão').fill('Período fictício explícito');await confirmed(page);}
 await page.getByRole('button',{name:'Substituir calendário',exact:true}).click();await selectFuture();await page.getByLabel('Motivo da decisão').fill('Calendário prospectivo fictício');await confirmed(page);
 await page.getByRole('button',{name:'Pausar, retomar ou cancelar',exact:true}).click();await selectFuture();await page.getByLabel('Ação na série').selectOption('cancel');await page.getByLabel('Motivo da decisão').fill('Cancelamento prospectivo fictício');await confirmed(page);
 const after=await f.rpc('get_personal_recurrence_occurrence',{p_key:before.key,p_cutoff:null});expect(after.key).toEqual(before.key);expect(after.due.amount_minor).toBe('10000');expect(after.conditions.nature).toBe('recurring_bill');expect((await f.rpc('get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
});

for(const width of [320,390,768,1440])test(`M2 auditoria: Central, nomes longos, foco e texto ampliado em ${width}px`,async({page})=>{
 const f=await ready();await operate(f,'C01','create_personal_recurrence',{p_terms:{name:'EnergiaDesconhecida'+ 'X'.repeat(65),direction:'expense',nature:'recurring_bill',forecast:{mode:'unknown',amount_minor:null},payment:{medium:'bank',account_id:null,card_id:null},category_id:null},p_schedule:{frequency:'monthly',anchor_on:f.day,starts_on:f.day,ends_before:null}});
 await page.setViewportSize({width,height:900});await login(page,f.user);await page.goto('/app/vencimentos');await expect(page.getByText('Aguardando confirmação',{exact:true}).first()).toBeVisible();await expect(page.getByRole('list',{name:'Lembretes internos'}).first()).toBeVisible();await accessible(page);
 await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});await accessible(page);await page.evaluate(()=>{document.documentElement.style.fontSize='';});await page.getByRole('button',{name:'Ativar tema escuro',exact:true}).click();await accessible(page);await page.getByRole('link',{name:'Recorrências e assinaturas',exact:true}).click();await page.getByRole('button',{name:'Criar recorrência',exact:true}).click();await expect(page.getByRole('heading',{name:'Nova recorrência',exact:true})).toBeFocused();await page.keyboard.press('Shift+Tab');expect(await page.evaluate(()=>!!document.activeElement?.closest('[role="dialog"]'))).toBe(true);await accessible(page);await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByRole('button',{name:'Criar recorrência',exact:true})).toBeFocused();
});

test('M2 auditoria: reload perde pedido em memória, não reenvia e permite consultar recibo histórico',async({page})=>{
 const f=await ready();await login(page,f.user);let writes=0;
 await page.route('**/rpc/create_personal_recurrence',async route=>{writes++;await route.fetch();await route.abort('failed');});await page.goto('/app/recorrencias');await page.getByRole('button',{name:'Criar recorrência',exact:true}).click();await page.getByLabel('Nome',{exact:true}).fill('Resultado após reload fictício');await page.getByRole('button',{name:'Consultar prévia',exact:true}).click();await page.getByRole('button',{name:'Confirmar decisão',exact:true}).click();await expect(page.getByRole('button',{name:'Recuperar pedido original',exact:true})).toBeVisible();await expect(page.getByText(/Recarregar ou sair pode perder essa recuperação/)).toBeVisible();await forceReload(page);await expect(page.getByRole('button',{name:'Abrir Resultado após reload fictício',exact:true})).toBeVisible();expect(writes).toBe(1);await expect(page.getByRole('button',{name:'Retomar pedido original'})).toHaveCount(0);await page.getByRole('button',{name:'Abrir Resultado após reload fictício',exact:true}).click();await page.getByRole('button',{name:'Ver recibo desta decisão'}).first().click();await expect(page.getByRole('heading',{name:'Recibo histórico, não posição financeira atual'})).toBeVisible();expect(writes).toBe(1);expect((await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100})).items.length).toBe(1);
});

test('M2 auditoria: Central separa consumo e fatura, mantém D desconhecido e não grava ao consultar',async({page})=>{
 const f=await ready();
 // S2 closes on the boundary day. A fixed 10/17 cycle falls outside the
 // default one-month horizon on days 10–16; that is valid product behavior.
 // Keep this positive fixture inside the horizon on either half of any month.
 const early=Number(f.day.slice(8))<16;
 const card=await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:null,p_expected_revision:'0',p_action:'create',p_data:{name:'Cartão Central fictício',closing_day:early?16:1,due_day:early?23:8}});
 const buy=await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card.card_id,p_expected_revision:'1',p_action:'purchase',p_data:{amount_minor:'10000',effective_on:f.day,description:'Consumo Central fictício'}});
 const cards=await f.rpc('get_personal_cards',{p_as_of:f.day,p_card_id:card.card_id,p_before:null});
 // Pin the financial cutoff, not the wall-clock day, which may roll over.
 expect(cards.as_of).toBe(f.day);
 expect(cards.cards).toHaveLength(1);
 expect(cards.cards[0].agenda.invoices).toHaveLength(1);
 expect(cards.cards[0].agenda.invoices[0].due_on<=cards.horizon).toBe(true);
 const made=await operate(f,'C01','create_personal_recurrence',{p_terms:{name:'Assinatura Central fictícia',direction:'expense',nature:'subscription',forecast:{mode:'estimated',amount_minor:'10000'},payment:{medium:'card',account_id:null,card_id:card.card_id},category_id:null},p_schedule:{frequency:'monthly',anchor_on:f.day,starts_on:f.day,ends_before:null}}),key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 await operate(f,'C10','allocate_personal_recurrence_evidence',{p_key:key,p_allocations:[{origin:{kind:'card_purchase',transaction_id:buy.transaction_id},amount_minor:'10000',expected_origin_revision:'0',replaces_allocation_id:null}],p_due_confirmation:null,p_override:{},p_accept_excess:false,p_reason:'Consumo reconhecido sem inferir dívida'});
 const before=await f.rpc('get_personal_recurrence_history',{p_series_id:key.series_id,p_key:null,p_cursor:null,p_page_size:100});await login(page,f.user);await page.goto('/app/vencimentos');await expect(page.getByRole('heading',{name:'Faturas de cartão · pagamentos a acompanhar',exact:true})).toBeVisible();await expect(page.locator('.rec-invoices .card-invoices > li')).toHaveCount(1);await expect(page.getByText(/E comprova consumo no cartão, não pagamento bancário/).first()).toBeVisible();await expect(page.getByText('Aguardando confirmação',{exact:true}).first()).toBeVisible();await expect(page.getByText('Integralmente atendida',{exact:true})).toHaveCount(0);await expect(page.locator('.recurrences')).not.toContainText('R$ 200,00');await expect(page.getByRole('button',{name:'Criar conta avulsa',exact:true})).toBeVisible();
 const after=await f.rpc('get_personal_recurrence_history',{p_series_id:key.series_id,p_key:null,p_cursor:null,p_page_size:100});expect(JSON.stringify(after)===JSON.stringify(before)).toBe(true);expect((await f.rpc('get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');const current=await f.rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null});expect(current.due.amount_minor).toBeNull();expect(current.attendance.gross_effective_minor).toBe('10000');expect(current.attendance.state).not.toBe('attended');await accessible(page);
});

test('Pós-M5: Central não antecipa fatura S2 posterior ao horizonte',async({page})=>{
 const f=await ready(),day=Number(f.day.slice(8));
 // Closing today starts the next cycle; same closing/due day makes its due
 // date fall in the following month, beyond the default one-month horizon.
 const card=await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:null,p_expected_revision:'0',p_action:'create',p_data:{name:'Fatura futura fictícia',closing_day:day,due_day:day}});
 await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card.card_id,p_expected_revision:'1',p_action:'purchase',p_data:{amount_minor:'10000',effective_on:f.day,description:'Consumo futuro fictício'}});
 const cards=await f.rpc('get_personal_cards',{p_as_of:f.day,p_card_id:card.card_id,p_before:null});
 expect(cards.as_of).toBe(f.day);
 expect(cards.cards).toHaveLength(1);
 expect(cards.cards[0].agenda.invoices).toHaveLength(1);
 expect(cards.cards[0].agenda.invoices[0].due_on>cards.horizon).toBe(true);
 await login(page,f.user);
 await page.goto('/app/vencimentos');
 await expect(page.getByText('Nenhuma fatura com restante positivo no horizonte consultado.',{exact:true})).toBeVisible();
 await expect(page.locator('.rec-invoices .card-invoices > li')).toHaveCount(0);
 expect((await f.rpc('get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
 const after=await f.rpc('get_personal_cards',{p_as_of:f.day,p_card_id:card.card_id,p_before:null});
 // A read crossing UTC midnight may update only this clock metadata. Keep
 // exact equality of the cutoff, horizon, transactions and all money fields.
 const {today:beforeDay,...beforePosition}=cards,{today:afterDay,...afterPosition}=after;
 expect(afterDay>=beforeDay).toBe(true);
 expect(afterPosition).toEqual(beforePosition);
});

test('M2 integrada C13: liberação parcial com resposta perdida invalida detalhe e calendário sem apagar história',async({page})=>{
 const f=await ready();let revision=0;let cardId:string|null=null;
 const cc=async(action:string,data:unknown)=>{const r=await f.rpc('mutate_personal_card',{p_request_id:randomUUID(),p_card_id:cardId,p_expected_revision:String(revision++),p_action:action,p_data:data});if(action==='create')cardId=r.card_id;return r;};
 await cc('create',{name:'Cartão integração C13 fictício',closing_day:10,due_day:17});const buys=[];
 for(const amount of ['2000','3000'])buys.push(await cc('purchase',{amount_minor:amount,effective_on:f.day,description:'Consumo legítimo integração C13'}));
 const made=await operate(f,'C01','create_personal_recurrence',{p_terms:{name:'Encerramento completo integração C13',direction:'expense',nature:'subscription',forecast:{mode:'fixed',amount_minor:'5000'},payment:{medium:'card',account_id:null,card_id:cardId},category_id:null},p_schedule:{frequency:'monthly',anchor_on:f.day,starts_on:f.day,ends_before:null}});
 const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 await operate(f,'C10','allocate_personal_recurrence_evidence',{p_key:key,p_allocations:buys.map((b,i)=>({origin:{kind:'card_purchase',transaction_id:b.transaction_id},amount_minor:i===0?'2000':'3000',expected_origin_revision:'0',replaces_allocation_id:null})),p_due_confirmation:null,p_override:{},p_accept_excess:false,p_reason:'Duas compras reconhecidas sem criar dinheiro'});
 for(const [i,b] of buys.entries())await cc('refund',{amount_minor:i===0?'2000':'3000',effective_on:f.day,purchase_root_id:b.transaction_id,description:'Devolução integral real fictícia'});
 let financialWrites=0;page.on('request',r=>{if(r.method()==='POST'&&/\/rpc\/(post_personal_movement|correct_personal_movement|mutate_personal_card|confirm_personal_import|undo_personal_import)$/.test(new URL(r.url()).pathname))financialWrites++;});
 await login(page,f.user);await openFirst(page);await page.getByRole('button',{name:'Encerrar por estorno integral',exact:true}).click();const refunds=page.getByRole('checkbox',{name:/Estorno de/});await expect(refunds).toHaveCount(2);await refunds.nth(0).check();await refunds.nth(1).check();await page.getByRole('checkbox',{name:/Confirmei que os estornos/}).check();await page.getByLabel('Motivo da decisão').fill('Fornecedor encerrou a obrigação com as duas provas');await confirmed(page);
 await expect(page.locator('.rec-status-closed_by_refund:visible')).toHaveCount(1);const before=await f.rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null});expect(before.closure.current_valid).toBe(true);expect(before.evidence.length).toBe(2);
 const sent:(string|null)[]=[];await page.route('**/rpc/release_personal_recurrence_evidence',async route=>{sent.push(route.request().postData());if(sent.length===1){await route.fetch();await route.abort('failed');}else await route.continue();});
 await page.getByRole('button',{name:'Liberar associação',exact:true}).click();await page.getByRole('checkbox',{name:/^Liberar /}).first().check();await page.getByLabel('Motivo da decisão').fill('Liberação parcial explícita da associação');await page.getByRole('button',{name:'Consultar prévia',exact:true}).click();await page.getByRole('button',{name:'Confirmar decisão',exact:true}).click();await expect(page.getByRole('button',{name:'Recuperar pedido original',exact:true})).toBeVisible();
 const committed=await f.rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null});expect(committed.closure.current_valid).toBe(false);expect(committed.attendance.state).toBe('needs_review');expect(committed.attendance.reasons).toContain('CLOSURE_PROOF_INVALID');
 await page.getByRole('button',{name:'Recuperar pedido original',exact:true}).click();await expect(page.getByText('Pedido recuperado por replay.',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Conferir recorrências',exact:true}).click();expect(sent.length).toBe(2);expect(sent[0]===sent[1]).toBe(true);
 // No manual reload: the confirmed replay must invalidate the mounted Q04/Q03.
 await expect(page.locator('.rec-status-needs_review:visible')).toHaveCount(1);await expect(page.locator('.rec-status-closed_by_refund:visible')).toHaveCount(0);const after=await f.rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null});expect(after.closure.requested_event_id===before.closure.requested_event_id).toBe(true);expect(after.evidence.length).toBe(1);
 const history=page.locator('.rec-history li').filter({hasText:'Encerramento por estorno'}).filter({visible:true});await expect(history).toHaveCount(1);await history.getByRole('button',{name:'Ver recibo desta decisão'}).click();await expect(page.getByRole('region',{name:'Recibo histórico'})).toContainText('C13');await page.getByRole('button',{name:'Fechar recibo histórico'}).click();
 await page.getByRole('button',{name:'Voltar à área',exact:true}).click();await expect(page.locator('.rec-status-needs_review:visible')).toHaveCount(1);await expect(page.locator('.rec-status-closed_by_refund:visible')).toHaveCount(0);
 const end=new Date(f.day+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+1);const calendar=await f.rpc('get_personal_recurrence_calendar',{p_range:{from:f.day,to:end.toISOString().slice(0,10)},p_cutoff:null,p_filters:{series_ids:[key.series_id]},p_cursor:null,p_page_size:10});expect(calendar.items[0].attendance.state).toBe('needs_review');expect(calendar.items[0].attendance.reasons).toContain('CLOSURE_PROOF_INVALID');
 const trail=await f.rpc('get_personal_recurrence_history',{p_series_id:key.series_id,p_key:key,p_cursor:null,p_page_size:100});expect(trail.items.filter((e:{event_type:string})=>e.event_type==='refund_closed').length).toBe(1);expect(trail.items.filter((e:{event_type:string})=>e.event_type==='evidence_released').length).toBe(1);expect(financialWrites).toBe(0);expect((await f.rpc('get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');await accessible(page);await page.getByRole('button',{name:'Ativar tema escuro',exact:true}).click();await accessible(page);
});

test.describe('M2 em contexto móvel com toque',()=>{
 test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 test('M2 auditoria: ação rápida mobile abre e fecha diálogo por toque sem perder o acionador',async({page})=>{
  const f=await ready();await login(page,f.user);await page.getByRole('button',{name:'Ações rápidas',exact:true}).tap();await page.getByRole('navigation',{name:'Ações rápidas no celular'}).getByRole('button',{name:'Criar recorrência',exact:true}).tap();await expect(page.getByRole('heading',{name:'Nova recorrência',exact:true})).toBeFocused();await accessible(page);await page.getByRole('button',{name:'Fechar operação de recorrência',exact:true}).tap();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByRole('button',{name:'Ações rápidas',exact:true})).toBeFocused();expect((await f.rpc('get_personal_recurrence_series',{p_series_id:null,p_cursor:null,p_page_size:100})).items.length).toBe(0);
 });
});
