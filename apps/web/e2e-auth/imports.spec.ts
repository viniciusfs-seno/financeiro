import {test,expect,type Page} from '@playwright/test';
import {navigateArea} from './navigation';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {readLocalAuth,createLocalTestUser,type LocalTestUser} from '../../../scripts/local-auth.mjs';
import {parseOfx,type ImportRow,type Statement} from '../../../packages/domain/src/imports.ts';
import {ofxStatement,formatOfx} from '../../../packages/domain/tests/fixtures/ofx-formatting.ts';
let auth:Awaited<ReturnType<typeof readLocalAuth>>;
const exceptions=new WeakMap<Page,boolean>();
test.beforeAll(async()=>{auth=await readLocalAuth();});
test.beforeEach(async({page})=>{exceptions.set(page,false);page.on('pageerror',()=>exceptions.set(page,true));});
test.afterEach(async({page})=>{expect(exceptions.get(page),'Nenhuma exceção no navegador').toBe(false);});

/** Only the affected S3 journey opts in. No raw values, URLs, bodies or error text leave the page. */
async function observeRuleInput(page:Page,emit:(summary:string)=>void=summary=>console.log(summary)){
 const started=performance.now(),transport:object[]=[];let sequence=0,documents=0,stopped=false;
 const note=(kind:string,detail:object={})=>{transport.push({seq:++sequence,ms:Math.round(performance.now()-started),kind,...detail});if(transport.length>8)transport.shift();};
 const route=(url:string)=>{try{return new URL(url).pathname==='/app/ajustes/regras'?'rules':'other';}catch{return 'unknown';}};
 const navigated=(frame:import('@playwright/test').Frame)=>{if(frame===page.mainFrame())note('navigation',{route:route(frame.url())});};
 const loaded=()=>{documents++;note('document-loaded');};
 const error=()=>note('javascript-error');
 const response=(value:import('@playwright/test').Response)=>{try{const method=new URL(value.url()).pathname.split('/').at(-1);if(method==='list_personal_categories'||method==='personal_import_rules')note('read-http-response',{method,status:value.status()});}catch{/* no response details */}};
 page.on('framenavigated',navigated);page.on('domcontentloaded',loaded);page.on('pageerror',error);page.on('response',response);
 const install=()=>{
  const events:object[]=[],ids=new WeakMap<HTMLInputElement,number>();let sequence=0,nextId=0,active=true;
  let main:Element|null=null,section:Element|null=null,input:HTMLInputElement|null=null;
  const started=performance.now();let previousRoute='';
  const currentRoute=()=>location.pathname==='/app/ajustes/regras'?'rules':'other';
  const isField=(node:EventTarget|null):node is HTMLInputElement=>node instanceof HTMLInputElement&&[...(node.labels??[])].some(label=>label.textContent?.trim()==='Texto da regra');
  function record(kind:string,node=input){
   if(node&&!ids.has(node))ids.set(node,++nextId);
   events.push({seq:++sequence,ms:Math.round(performance.now()-started),kind,route:currentRoute(),element:node?ids.get(node):null,connected:!!node?.isConnected,visible:!!node?.isConnected&&!!node.getClientRects().length&&!node.hidden,enabled:!!node&&!node.matches(':disabled'),focus:node===document.activeElement?'input':document.activeElement?.id==='page-title'?'title':'other',length:node?.value.length??null,expected:node?.value==='MP *ACADEMIA',empty:node?.value===''});
   if(events.length>32)events.shift();
  }
  function inspect(){
   const path=currentRoute();if(path!==previousRoute){previousRoute=path;record('route');}
   const nextMain=document.getElementById('main-content');
   if(nextMain!==main){mainObserver.disconnect();main=nextMain;if(main&&active)mainObserver.observe(main,{childList:true});}
   const nextSection=path==='rules'?main?.querySelector(':scope > section.imports')??null:null;
   if(nextSection!==section){sectionObserver.disconnect();section=nextSection;if(section&&active)sectionObserver.observe(section,{childList:true,subtree:true});}
   const next=section?[...section.querySelectorAll('input')].find(isField)??null:null;
   if(next!==input){if(input)record('field-disconnected-or-replaced');input=next;if(input)record('field-mounted');}
  }
  const safeInspect=()=>{try{inspect();}catch{/* never create an application error */}};
  const mainObserver=new MutationObserver(safeInspect),sectionObserver=new MutationObserver(safeInspect);
  const event=(value:Event)=>{try{if(isField(value.target)){inspect();record(value.type,value.target);}else if(value.type==='focusin')inspect();}catch{/* passive collection only */}};
  const kinds=['input','change','blur','focusin'] as const;
  for(const kind of kinds)document.addEventListener(kind,event,{capture:true,passive:true});
  safeInspect();
  const stop=()=>{active=false;mainObserver.disconnect();sectionObserver.disconnect();for(const kind of kinds)document.removeEventListener(kind,event,true);};
  (window as unknown as {__s3RuleInput:RuleInputProbe}).__s3RuleInput={checkpoint(kind){if(['before-fill','after-fill','value-confirmed','category-selected','failure'].includes(kind)){try{inspect();record(kind);}catch{/* best effort */}}},read(){return events.slice();},stop};
 };
 // A reload is recorded by Node; the lost DOM buffer is reported as unavailable, never recovered.
 let installed=false;
 try{await page.evaluate(install);installed=true;}catch{/* observation must not fail the journey */}
 const read=async(capture=false)=>{try{return await page.evaluate(capture=>{const probe=(window as unknown as {__s3RuleInput?:RuleInputProbe}).__s3RuleInput;if(capture)probe?.checkpoint('failure');return probe?.read()??null;},capture);}catch{return null;}};
 return {
  async checkpoint(kind:'before-fill'|'after-fill'|'value-confirmed'|'category-selected'){try{await page.evaluate(k=>(window as unknown as {__s3RuleInput?:RuleInputProbe}).__s3RuleInput?.checkpoint(k),kind);}catch{/* best effort */}},
  read,
  async failure(){try{emit('S3_INPUT_DIAGNOSTIC '+JSON.stringify({version:1,installed,stopped,documentsSinceInstall:documents,dom:await read(true),transport:transport.slice()}));}catch{/* preserve the original error, including when the sink fails */}},
  async dispose(){stopped=true;page.off('framenavigated',navigated);page.off('domcontentloaded',loaded);page.off('pageerror',error);page.off('response',response);try{await page.evaluate(()=>(window as unknown as {__s3RuleInput?:RuleInputProbe}).__s3RuleInput?.stop());}catch{/* context may have closed */}},
 };
}
type RuleInputProbe={checkpoint:(kind:string)=>void;read:()=>object[];stop:()=>void};

async function api(user:LocalTestUser,method:string,body:unknown){
 const login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
 if(!login.ok)throw new Error('Login fictício indisponível');const token=(await login.json()).access_token;
 const response=await fetch(auth.url+'/rest/v1/rpc/'+method,{method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok){const error=await response.json().catch(()=>null);const code=typeof error?.code==='string'&&/^(?:[A-Z0-9]{5}|PGRST\d{3})$/.test(error.code)?error.code:'omitido';throw new Error(`RPC fictícia ${method}: HTTP ${response.status}, código ${code}, corpo omitido`);}return response.json();
}
async function setup(page:Page,width=1440,timezone='UTC'){
 const user=await createLocalTestUser(auth);
 const f=await api(user,'complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Importação fictícia',p_timezone:timezone,p_account_name:'Conta fictícia S3',p_opening_amount_minor:'100000',p_opening_on:'2020-01-02'});
 await page.setViewportSize({width,height:900});await page.goto('/entrar');await page.getByLabel('E-mail de teste').fill(user.email);await page.getByLabel('Senha local').fill(user.password);await page.getByRole('button',{name:'Entrar',exact:true}).click();
 await page.waitForURL('**/app');await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.000,00');
 await navigateArea(page,'Lançamentos');
 await page.getByRole('link',{name:'Importar extrato e consultar lotes'}).click();await expect(page.getByRole('heading',{name:'Importar extrato',exact:true})).toBeVisible();
 return {user,f};
}
async function upload(page:Page,text:string,name='ficticio.csv'){await page.getByLabel('Arquivo fictício',{exact:true}).setInputFiles({name,mimeType:name.endsWith('ofx')?'application/x-ofx':'text/csv',buffer:Buffer.from(text)});await page.getByRole('button',{name:'Interpretar arquivo',exact:true}).click();}
async function consult(page:Page){await page.getByRole('button',{name:'Consultar correspondências',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Processando'})).toHaveCount(0);}
async function confirm(page:Page){await page.getByRole('button',{name:'Revisar confirmação',exact:true}).click();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();await expect(page.getByRole('heading',{name:'Importação confirmada',exact:true})).toBeVisible();}
async function accessible(page:Page){const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(violations.map(v=>v.id)).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}

for(const version of ['160','230'] as const)test(`S3 estrutura OFX ${version}: worker e HTTP reais com 500 linhas, replay e desfazer`,async({page})=>{
 // Observe the real UI worker without changing its input, messages or lifecycle.
 await page.addInitScript(()=>{const NativeWorker=window.Worker;window.Worker=class extends NativeWorker{
  constructor(url:string|URL,options?:WorkerOptions){super(url,options);this.addEventListener('message',event=>{
   (window as unknown as {__ofxWorker:unknown}).__ofxWorker=JSON.parse(JSON.stringify(event.data,(_,value)=>typeof value==='bigint'?value.toString():value));
  });}
 };});
 const {user,f}=await setup(page),compact=ofxStatement(version),text=formatOfx(compact,'          ','\r\n',true,version==='160');
 const expected=parseOfx(compact),projection=JSON.parse(JSON.stringify(expected.rows,(_,value)=>typeof value==='bigint'?value.toString():value));
 type WorkerResult={ok:boolean;fileDigest:string;sourceDigest:string;statement:Omit<Statement,'rows'>&{rows:(Omit<ImportRow,'amount'>&{amount:string|null})[]}};
 const workerResult=async()=>await page.evaluate(()=>(window as unknown as {__ofxWorker:unknown}).__ofxWorker) as WorkerResult;
 await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');await upload(page,text,'500-indentadas-ficticias.ofx');await expect(page.getByLabel(/^Decisão da linha 1(?!\d)/)).toBeVisible();
 const worker=await workerResult();expect(worker.ok).toBe(true);expect(worker.statement.rows).toEqual(projection);expect(worker.statement.source).toBeNull();
 // Review every generated decision against the known fixture; no production auto-classification.
 const data={version:1,account_id:f.first_asset_account_id,file_digest:worker.fileDigest,source_digest:worker.sourceDigest,parser:worker.statement.parser,mapping:null,
  rows:worker.statement.rows.map((row,i)=>({ordinal:row.ordinal,decision:i%2===0?'income':'expense',date:row.date,amount_minor:row.amount,description:row.description,external_id:row.externalId,entry_id:null,category_id:null,reason:null,distinct:false}))};
 expect(data.rows).toHaveLength(500);expect(new Set(data.rows.map(row=>row.external_id)).size).toBe(500);
 const snapshot=await api(user,'preview_personal_import',{p_data:data});expect(snapshot.candidates).toEqual([]);expect(snapshot.identities).toEqual([]);
 expect((await api(user,'get_personal_import',{})).items).toEqual([]);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
 const id=randomUUID(),prepared={...data,snapshot},first=await api(user,'confirm_personal_import',{p_request_id:id,p_data:prepared});
 expect(first.rows).toHaveLength(500);expect(new Set(first.rows.map((row:{entry_id:string})=>row.entry_id)).size).toBe(500);
 const replay=await api(user,'confirm_personal_import',{p_request_id:id,p_data:prepared});expect(replay.replayed).toBe(true);expect(replay.rows).toEqual(first.rows);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('99750');
 const period=await api(user,'get_personal_period_summary',{p_from:'2020-01-02',p_to:'2020-01-02'});expect(period.income_minor).toBe('62500');expect(period.expense_minor).toBe('62750');
 const login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
 expect(login.ok).toBe(true);const token=(await login.json()).access_token;
 async function table(name:string,query:string){const response=await fetch(`${auth.url}/rest/v1/${name}?${query}`,{headers:{apikey:auth.publicKey,Authorization:'Bearer '+token}});expect(response.ok).toBe(true);return response.json();}
 const claims=await table('import_claims','select=external_id,active&order=external_id');expect(claims).toEqual(data.rows.map(row=>({external_id:row.external_id,active:true})));
 expect(await table('journal_entries','select=id')).toHaveLength(501);
 await page.getByRole('button',{name:'Cancelar e limpar arquivo',exact:true}).click();
 await upload(page,compact,'500-compactas-ficticias.ofx');await expect(page.getByLabel(/^Decisão da linha 1(?!\d)/)).toBeVisible();const equivalent=await workerResult();
 expect(equivalent.statement.rows).toEqual(worker.statement.rows);expect(equivalent.sourceDigest).toBe(worker.sourceDigest);expect(equivalent.fileDigest).not.toBe(worker.fileDigest);
 const observed=await api(user,'preview_personal_import',{p_data:{...data,file_digest:equivalent.fileDigest}});expect(observed.identities).toHaveLength(500);expect(observed.candidates).toHaveLength(500);
 const undoId=randomUUID();const undone=await api(user,'undo_personal_import',{p_request_id:undoId,p_batch_id:id,p_reason:'Desfazer 500 fatos fictícios',p_preview:false});expect(undone.effects).toHaveLength(500);expect(undone.reversals).toHaveLength(500);
 const undoReplay=await api(user,'undo_personal_import',{p_request_id:undoId,p_batch_id:id,p_reason:'Desfazer 500 fatos fictícios',p_preview:false});expect(undoReplay.replayed).toBe(true);expect(undoReplay.effects).toEqual(undone.effects);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
 const after=await api(user,'get_personal_period_summary',{p_from:'2020-01-02',p_to:'2020-01-02'});expect(after.income_minor).toBe('0');expect(after.expense_minor).toBe('0');
 expect(await table('import_claims','select=external_id,active&order=external_id')).toEqual(claims.map((claim:{external_id:string})=>({...claim,active:false})));
 const count=await fetch(auth.url+'/rest/v1/journal_entries?select=id',{headers:{apikey:auth.publicKey,Authorization:'Bearer '+token,Prefer:'count=exact',Range:'0-0'}});expect(count.ok).toBe(true);expect(count.headers.get('content-range')).toBe('0-0/1001');
 const receipt=await api(user,'get_personal_import',{p_batch_id:id});expect(receipt.undone).toBe(true);expect(receipt.rows).toEqual(first.rows);
});

test('S3 estrutura: conteúdo inesperado é recusado no worker antes de produzir fatos financeiros',async({page})=>{
 const {user}=await setup(page);await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');let calls=0;
 page.on('request',request=>{if(/\/rpc\/(?:preview_personal_import|confirm_personal_import)$/.test(request.url()))calls++;});
 const base=ofxStatement('230',1);
 for(const [text,message] of [[base.replace('<BANKTRANLIST>','<BANKTRANLIST>INESPERADO'),'estrutural'],['INESPERADO'+base,'cabeçalho'],[base.replace('</STMTRS>','<EXTRA>A<X>B</X></EXTRA></STMTRS>'),'textual']]){
  await upload(page,text,'malformado-ficticio.ofx');await expect(page.getByRole('alert').filter({hasText:message})).toBeVisible();await expect(page.getByLabel('Decisão da linha 1')).toHaveCount(0);
 }
 expect(calls).toBe(0);expect((await api(user,'get_personal_import',{})).items).toEqual([]);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
});

for(const version of ['203','230'])test(`S3 OFX XML ${version}: worker preserva identidades literais, sobreposição e desfazer`,async({page})=>{
 const {user,f}=await setup(page);
 const fixture=readFileSync('packages/domain/tests/fixtures/s3-extrato-ficticio.ofx','utf8');
 const body=fixture.slice(fixture.indexOf('<OFX>')).trim(),trn=/<STMTTRN>[\s\S]*?<\/STMTTRN>/.exec(body)![0];
 const file=(ids:string[],bank='1')=>`<?xml version="1.0"?><?OFX VERSION="${version}"?>`+body.replace(/<BANKID>[\s\S]*?<\/BANKID>/,`<BANKID>${bank}</BANKID>`).replace(trn,ids.map(id=>trn.replace(/<FITID>[\s\S]*?<\/FITID>/,`<FITID>${id}</FITID>`)).join(''));
 const requests:{rows:{external_id?:string;decision:string}[];source_digest:string}[]=[];
 page.on('request',request=>{if(request.url().endsWith('/rpc/preview_personal_import'))requests.push(request.postDataJSON().p_data);});
 await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');
 await upload(page,file(['1','&amp;#49;']),'entidades-ficticias.ofx');
 await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();
 for(const ordinal of [1,2])await page.getByLabel(`Decisão da linha ${ordinal}`).selectOption('expense');
 for(const checkbox of await page.getByLabel('Confirmo que esta é uma movimentação distinta dos candidatos').all())await checkbox.check();
 await consult(page);expect(requests.at(-1)!.rows.map(row=>row.external_id)).toEqual(['1','&#49;']);
 await confirm(page);
 const first=(await api(user,'get_personal_import',{})).items[0];
 expect(first.rows.map((row:{decision:string})=>row.decision)).toEqual(['expense','expense']);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('90000');
 const login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
 expect(login.ok).toBe(true);const token=(await login.json()).access_token;
 const claims=await fetch(auth.url+`/rest/v1/import_claims?select=external_id,active&account_id=eq.${f.first_asset_account_id}&order=external_id`,{headers:{apikey:auth.publicKey,Authorization:'Bearer '+token}});
 expect(claims.ok).toBe(true);expect(await claims.json()).toEqual([{external_id:'&#49;',active:true},{external_id:'1',active:true}]);
 await upload(page,file(['&#49;','&#38;#49;'],'&#49;'),'sobreposto-ficticio.ofx');await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await consult(page);
 expect(requests.at(-1)!.source_digest).toBe(requests[0].source_digest);
 expect(requests.at(-1)!.rows.map(row=>row.external_id)).toEqual(['1','&#49;']);
 for(const ordinal of [1,2]){await page.getByLabel(`Decisão da linha ${ordinal}`).selectOption('duplicate');await page.getByLabel(`Registro existente da linha ${ordinal}`).selectOption(first.rows[ordinal-1].entry_id);}
 await confirm(page);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('90000');
 const overlap=(await api(user,'get_personal_import',{})).items.find((batch:{batch_id:string})=>batch.batch_id!==first.batch_id);
 expect(overlap.rows.map((row:{decision:string})=>row.decision)).toEqual(['duplicate','duplicate']);
 await upload(page,file(['1','&amp;#49;'],'&amp;#49;'),'outra-fonte-ficticia.ofx');await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();
 const otherPreview=page.waitForResponse(response=>response.url().endsWith('/rpc/preview_personal_import'));await consult(page);
 expect((await (await otherPreview).json()).identities).toEqual([]);expect(requests.at(-1)!.source_digest).not.toBe(requests[0].source_digest);
 await page.getByRole('button',{name:'Cancelar e limpar arquivo',exact:true}).click();
 for(const batch of [overlap,first]){
  await page.getByRole('button',{name:`Desfazer lote ${batch.batch_id.slice(-8)}`,exact:true}).click();await page.getByLabel('Motivo para desfazer').fill('Desfazer fictício de entidades');
  await page.getByRole('button',{name:'Verificar dependências',exact:true}).click();await page.getByRole('button',{name:'Confirmar desfazer',exact:true}).click();await expect(page.getByRole('region',{name:'Desfazer importação',exact:true})).toHaveCount(0);
 }
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
 expect((await api(user,'get_personal_import',{p_batch_id:first.batch_id})).rows.map((row:{entry_id:string})=>row.entry_id)).toEqual(first.rows.map((row:{entry_id:string})=>row.entry_id));
});

test('S3 XML: campos codificados inválidos são recusados no worker antes de qualquer RPC financeira',async({page})=>{
 const {user}=await setup(page);await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');
 const fixture=readFileSync('packages/domain/tests/fixtures/s3-extrato-ficticio.ofx','utf8'),body=fixture.slice(fixture.indexOf('<OFX>')).trim();
 let calls=0;page.on('request',request=>{if(/\/rpc\/(?:preview_personal_import|confirm_personal_import)$/.test(request.url()))calls++;});
 for(const [field,value,message] of [['CURDEF','&amp;#66;RL','Moeda diferente'],['ACCTTYPE','&amp;#67;HECKING','Tipo de conta'],['CODE','&amp;#48;','falha de processamento'],['FITID','&#1;','Unicode inválido'],['FITID','1<X>2</X>','textual']]){
  const text='<?xml version="1.0"?><?OFX VERSION="230"?>'+body.replace(new RegExp(`<${field}>[\\s\\S]*?</${field}>`),`<${field}>${value}</${field}>`);
  await upload(page,text,'recusado-ficticio.ofx');await expect(page.getByRole('alert').filter({hasText:message})).toBeVisible();await expect(page.getByLabel('Decisão da linha 1')).toHaveCount(0);
 }
 expect(calls).toBe(0);expect((await api(user,'get_personal_import',{})).items).toEqual([]);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
});

for(const version of ['203','230'])test(`S3 XML ${version}: ID decodificado longo segue exclusão explícita no worker e no banco`,async({page})=>{
 const {user}=await setup(page),invalid='é'.repeat(301),reason='Excluir identidade longa fictícia';
 const fixture=readFileSync('packages/domain/tests/fixtures/s3-extrato-ficticio.ofx','utf8'),body=fixture.slice(fixture.indexOf('<OFX>')).trim(),trn=/<STMTTRN>[\s\S]*?<\/STMTTRN>/.exec(body)![0];
 const badAmount=trn.replace(/<FITID>[\s\S]*?<\/FITID>/,'<FITID>valor-invalido-ficticio</FITID>').replace('-50.00','-1,234');
 const text=`<?xml version="1.0"?><?OFX VERSION="${version}"?>`+body.replace(trn,trn.replace(/<FITID>[\s\S]*?<\/FITID>/,`<FITID>${'&#233;'.repeat(301)}</FITID>`)+badAmount+trn);
 await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');await upload(page,text,'limite-xml-ficticio.ofx');
 await expect(page.getByRole('alert').filter({hasText:'Identificador externo maior que 300 caracteres.'})).toBeVisible();
 await expect(page.getByRole('alert').filter({hasText:'Valor OFX inválido.'})).toBeVisible();
 for(const ordinal of [1,2]){const decision=page.getByLabel(`Decisão da linha ${ordinal}`);expect(await decision.locator('option').evaluateAll(options=>options.map(o=>(o as HTMLOptionElement).value))).toEqual(['review','exclude']);await decision.selectOption('exclude');}
 await page.getByLabel('Decisão da linha 3').selectOption('expense');await consult(page);
 await expect(page.getByRole('button',{name:'Revisar confirmação',exact:true})).toBeDisabled();
 for(const ordinal of [1,2])await page.getByLabel(`Motivo da linha ${ordinal}`).fill(reason);const sent=page.waitForRequest(request=>request.url().endsWith('/rpc/preview_personal_import'));await consult(page);
 const payload=(await sent).postDataJSON().p_data;expect(payload.rows.slice(0,2)).toEqual([1,2].map(ordinal=>({ordinal,decision:'exclude',reason})));expect(JSON.stringify(payload).includes(invalid)).toBe(false);expect(JSON.stringify(payload).includes('valor-invalido-ficticio')).toBe(false);
 await confirm(page);const batch=(await api(user,'get_personal_import',{})).items[0];
 for(const row of batch.rows.slice(0,2))expect(row).toMatchObject({decision:'exclude',reason,entry_id:null,description:null,amount_minor:null});expect(JSON.stringify(batch).includes(invalid)).toBe(false);expect(JSON.stringify(batch).includes('valor-invalido-ficticio')).toBe(false);
 expect(batch.rows[2].decision).toBe('expense');expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('95000');
});

for(const operation of ['expense','transfer','payment'])test(`S3 claim ativo corrigido: ${operation}, escolha explícita, recibo e desfazer`,async({page})=>{
 const {user,f}=await setup(page);let entry:string|undefined,destination:string|null=null,card:string|undefined,transaction:string|undefined,invoice:string|undefined;
 if(operation==='transfer'){
  destination=(await api(user,'create_personal_asset_account',{p_request_id:randomUUID(),p_name:'Destino fictício da cadeia',p_opening_amount_minor:'0',p_opening_on:'2020-01-02'})).account_id;
  entry=(await api(user,'post_personal_movement',{p_request_id:randomUUID(),p_kind:'transfer',p_account_id:f.first_asset_account_id,p_destination_account_id:destination,p_amount_minor:'5000',p_effective_on:'2020-01-02',p_description:'Transferência fictícia',p_category_id:null})).entry_id;
 }
 if(operation==='payment'){
  card=(await api(user,'mutate_personal_card',{p_request_id:randomUUID(),p_card_id:null,p_expected_revision:'0',p_action:'create',p_data:{name:'Cartão fictício da cadeia',closing_day:10,due_day:17}})).card_id;
  await api(user,'mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card,p_expected_revision:'1',p_action:'purchase',p_data:{amount_minor:'30000',effective_on:'2020-01-02',description:'Compra fictícia'}});
  invoice=(await api(user,'get_personal_cards',{p_as_of:'2020-01-02',p_from:'2020-01-02'})).cards[0].agenda.invoices[0].id;
  transaction=(await api(user,'mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card,p_expected_revision:'2',p_action:'payment',p_data:{amount_minor:'15000',effective_on:'2020-01-02',description:'Pagamento fictício',invoice_id:invoice,account_id:f.first_asset_account_id}})).transaction_id;
  entry=(await api(user,'get_personal_cards',{p_card_id:card,p_as_of:'2020-01-02',p_from:'2020-01-02'})).cards[0].transactions.find((t:{id:string})=>t.id===transaction).entry_id;
 }
 const amount=operation==='payment'?'15000':'5000';
 const ofx=`OFXHEADER:100\nVERSION:102\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>000<ACCTID>CADEIA-FICTICIA<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20200102<TRNAMT>-${operation==='payment'?'150.00':'50.00'}<FITID>FITID-ATIVO-FICTICIO<MEMO>Fato bancário fictício</STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
 await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');await upload(page,ofx,'primeiro-ficticio.ofx');await expect(page.getByLabel('Decisão da linha 1')).toBeVisible();await consult(page);
 await page.getByLabel('Decisão da linha 1').selectOption(operation==='expense'?'expense':'link');if(entry)await page.getByLabel('Registro existente da linha 1').selectOption(entry);await confirm(page);
 const original=(await api(user,'get_personal_import',{})).items[0];entry=original.rows[0].entry_id;
 let target:string;
 if(operation==='payment'){
  const replacement=await api(user,'mutate_personal_card',{p_request_id:randomUUID(),p_card_id:card,p_expected_revision:'3',p_action:'correct',p_data:{transaction_id:transaction,reason:'Corrigir fictício',replacement:{kind:'payment',amount_minor:amount,effective_on:'2020-01-02',description:'Pagamento substituto fictício',invoice_id:invoice,account_id:f.first_asset_account_id}}});
  target=(await api(user,'get_personal_cards',{p_card_id:card,p_as_of:'2020-01-02',p_from:'2020-01-02'})).cards[0].transactions.find((t:{id:string})=>t.id===replacement.transaction_id).entry_id;
 }else target=(await api(user,'correct_personal_movement',{p_request_id:randomUUID(),p_entry_id:entry,p_reason:'Corrigir fictício',p_replacement:{version:1,kind:operation,account_id:f.first_asset_account_id,destination_account_id:destination,category_id:null,amount_minor:amount,effective_on:'2020-01-02',description:'Substituto fictício'}})).replacement_entry_id;
 const before=(await api(user,'get_personal_account_snapshot',{})).total_balance_minor;
 await upload(page,ofx+'\n','sobreposto-ficticio.ofx');await expect(page.getByLabel('Decisão da linha 1')).toBeVisible();await consult(page);
 await expect(page.getByText(/registro anteriormente observado foi corrigido/)).toBeVisible();
 const choice=page.getByLabel('Decisão da linha 1');expect(await choice.locator('option').evaluateAll(options=>options.map(o=>(o as HTMLOptionElement).value))).toEqual(['review','link']);
 await choice.selectOption('link');const options=page.getByLabel('Registro existente da linha 1');await expect(options.locator(`option[value="${entry}"]`)).toHaveCount(0);await options.selectOption(target);
 if(operation==='expense'){
  let lost=false;await page.route('**/rest/v1/rpc/confirm_personal_import',async route=>{if(lost){await route.continue();return;}lost=true;await route.fetch();await route.abort('failed');});
  await page.getByRole('button',{name:'Revisar confirmação',exact:true}).click();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'repita este mesmo pedido'})).toBeVisible();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();await expect(page.getByRole('heading',{name:'Importação confirmada',exact:true})).toBeVisible();
 }else await confirm(page);
 await expect(page.getByText('Linha 1: vínculo explícito ao substituto registrado; identidade histórica preservada.')).toBeVisible();
 const history=(await api(user,'get_personal_import',{})).items,linked=history.find((b:{rows:{entry_id:string}[]})=>b.rows[0].entry_id===target);
 expect(linked.rows[0].reconciled_from_entry_id).toBe(entry);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe(before);
 await page.getByRole('button',{name:`Desfazer lote ${linked.batch_id.slice(-8)}`,exact:true}).click();await page.getByLabel('Motivo para desfazer').fill('Desfazer somente vínculo fictício');
 await page.getByRole('button',{name:'Verificar dependências',exact:true}).click();await page.getByRole('button',{name:'Confirmar desfazer',exact:true}).click();
 await expect(page.getByRole('region',{name:'Desfazer importação',exact:true})).toHaveCount(0);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe(before);
 expect((await api(user,'get_personal_import',{p_batch_id:original.batch_id})).rows[0].entry_id).toBe(entry);
});

test.describe('S3 auditoria de datas futuras',()=>{
 test.use({timezoneId:'America/Adak'});
 for(const profile of ['csv','102','160','203','230'])test(`dia financeiro e exclusão explícita ${profile}`,async({page})=>{
  const {user}=await setup(page,1440,'Pacific/Kiritimati');
  const today=(await api(user,'get_personal_account_snapshot',{})).as_of;
  const tomorrow=new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  const br=(d:string)=>d.split('-').reverse().join('/');
  const futureId='FUTURO-FICTICIO-NAO-PERSISTIR';
  let contents:string;
  if(profile==='csv'){
   await page.getByLabel('Coluna do identificador (opcional)').fill('4');await expect(page.getByLabel('Coluna do identificador (opcional)')).toHaveValue('4');
   contents=`Data;Descrição;Valor;ID\n02/01/2020;Histórica fictícia;-25,00;historica\n${br(today)};Hoje fictício;-10,00;hoje\n${br(tomorrow)};Futura fictícia;-99,00;${futureId}`;
  }else{
   await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');
   const tx=(date:string,amount:string,id:string)=>`<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>${date.replaceAll('-','')}</DTPOSTED><TRNAMT>${amount}</TRNAMT><FITID>${id}</FITID><MEMO>Movimento fictício</MEMO></STMTTRN>`;
   const body=`<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL</CURDEF><BANKACCTFROM><BANKID>000</BANKID><ACCTID>FICTICIA-FUTURO</ACCTID><ACCTTYPE>CHECKING</ACCTTYPE></BANKACCTFROM><BANKTRANLIST>${tx('2020-01-02','-25.00','historica')}${tx(today,'-10.00','hoje')}${tx(tomorrow,'-99.00',futureId)}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
   contents=['102','160'].includes(profile)?`OFXHEADER:100\nVERSION:${profile}\n${body.replace(/<\/(?:CURDEF|BANKID|ACCTID|ACCTTYPE|TRNTYPE|DTPOSTED|TRNAMT|FITID|MEMO)>/g,'')}`:`<?xml version="1.0"?><?OFX OFXHEADER="200" VERSION="${profile}"?>${body}`;
  }
  const first=profile==='csv'?2:1,second=first+1,future=first+2;
  await upload(page,contents,`datas-ficticias.${profile==='csv'?'csv':'ofx'}`);
  await expect(page.getByLabel(`Decisão da linha ${future}`)).toBeVisible();
  // A consulta automática da importação assistida já recusa a data futura antes de qualquer escolha.
  await expect(page.getByRole('alert').filter({hasText:'Data futura no fuso financeiro'})).toBeVisible();
  for(const ordinal of [first,second])await page.getByLabel(`Decisão da linha ${ordinal}`).selectOption('expense');
  await consult(page);
  await expect(page.getByRole('alert').filter({hasText:'Data futura no fuso financeiro'})).toBeVisible();
  const choice=page.getByLabel(`Decisão da linha ${future}`);
  expect(await choice.locator('option').evaluateAll(options=>options.map(o=>(o as HTMLOptionElement).value))).toEqual(['review','exclude']);
  await expect(page.getByRole('heading',{name:new RegExp('^Linha '+future+':')}).locator('..').getByText(new RegExp(tomorrow))).toBeVisible();
  expect((await api(user,'get_personal_import',{})).items).toHaveLength(0);
  expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
  await choice.selectOption('exclude');await consult(page);await expect(page.getByRole('button',{name:'Revisar confirmação',exact:true})).toBeDisabled();
  await page.getByLabel(`Motivo da linha ${future}`).fill('Excluir previsão fictícia');await consult(page);
  await expect(page.getByRole('region',{name:'Movimentação bruta interpretada'})).toContainText('134,00');
  await expect(page.getByRole('region',{name:'Novas receitas e despesas selecionadas'})).toContainText('35,00');
  await expect(page.getByRole('region',{name:'Novas receitas e despesas selecionadas'})).not.toContainText('134,00');
  await expect(page.getByLabel(`Decisão da linha ${first}`)).toHaveValue('expense');await expect(page.getByLabel(`Decisão da linha ${second}`)).toHaveValue('expense');
  let lost=false;
  if(profile==='csv')await page.route('**/rpc/confirm_personal_import',async route=>{if(!lost){lost=true;const response=await route.fetch();expect(response.status()).toBe(200);await route.abort('connectionfailed');}else await route.continue();});
  if(profile==='csv'){
   await page.getByRole('button',{name:'Revisar confirmação',exact:true}).click();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();
   await expect(page.getByRole('alert').filter({hasText:'repita este mesmo pedido'})).toBeVisible();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();await expect(page.getByRole('heading',{name:'Importação confirmada',exact:true})).toBeVisible();expect(lost).toBe(true);
  }else await confirm(page);
  const batches=(await api(user,'get_personal_import',{})).items;expect(batches).toHaveLength(1);
  const excluded=batches[0].rows[2];expect(excluded.decision).toBe('exclude');expect(excluded.date).toBeNull();expect(excluded.description).toBeNull();expect(excluded.entry_id).toBeNull();
  expect(JSON.stringify(batches).includes(futureId)).toBe(false);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('96500');
 });
});

test('S3 auditoria identidade histórica: correção não libera FITID para outra despesa, mas admite vínculo explícito ao substituto',async({page})=>{
 const {user,f}=await setup(page);await upload(page,'Data;Descrição;Valor\n02/01/2020;Pix fictício;-50,00');
 await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await page.getByLabel('Decisão da linha 2').selectOption('expense');await consult(page);await confirm(page);
 const original=(await api(user,'get_personal_import',{})).items[0].rows[0].entry_id;
 const ofx='OFXHEADER:100\nVERSION:102\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>000<ACCTID>FICTICIA-AUDITORIA<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20200102<TRNAMT>-50.00<FITID>AUDITORIA-FITID<MEMO>Pix fictício</STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
 await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');await upload(page,ofx,'auditoria-ficticia.ofx');await expect(page.getByLabel('Decisão da linha 1')).toBeVisible();await consult(page);
 await page.getByLabel('Decisão da linha 1').selectOption('duplicate');await page.getByLabel('Registro existente da linha 1').selectOption(original);await confirm(page);
 const observation=(await api(user,'get_personal_import',{})).items.find((b:{parser:string})=>b.parser==='s3:1:ofx:102');
 await api(user,'undo_personal_import',{p_request_id:randomUUID(),p_batch_id:observation.batch_id,p_reason:'Desfazer observação fictícia',p_preview:false});
 const correction=await api(user,'correct_personal_movement',{p_request_id:randomUUID(),p_entry_id:original,p_reason:'Substituir fictício',p_replacement:{version:1,kind:'expense',account_id:f.first_asset_account_id,destination_account_id:null,category_id:null,amount_minor:'5000',effective_on:'2020-01-02',description:'Pix corrigido fictício'}});
 await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');await upload(page,ofx+'\n','sobreposicao-com-outros-bytes.ofx');await expect(page.getByLabel('Decisão da linha 1')).toBeVisible();await consult(page);
 await page.getByLabel('Decisão da linha 1').selectOption('expense');await page.getByLabel('Confirmo que esta é uma movimentação distinta dos candidatos').check();
 await page.getByRole('button',{name:'Revisar confirmação',exact:true}).click();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();
 await expect(page.getByRole('alert').filter({hasText:'Identificador bancário já observado ou divergente'})).toBeVisible();
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('95000');expect((await api(user,'get_personal_import',{})).items).toHaveLength(2);
 await page.getByLabel('Decisão da linha 1').selectOption('link');await page.getByLabel('Registro existente da linha 1').selectOption(correction.replacement_entry_id);await consult(page);await confirm(page);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('95000');
 const linked=(await api(user,'get_personal_import',{})).items.find((b:{rows:{decision:string;entry_id:string}[]})=>b.rows[0].decision==='link');
 expect(linked.rows[0].entry_id).toBe(correction.replacement_entry_id);expect(linked.rows[0].entry_id).not.toBe(original);
});

for(const format of ['csv','ofx'])test(`S3 P2 ID longo: ${format} exclui explicitamente sem conteúdo bruto e confirma linha válida`,async({page})=>{
 const {user}=await setup(page),valid='😀'.repeat(300),invalid=valid+'x',reason='Excluir linha fictícia inválida';
 const ordinals=format==='csv'?[2,3]:[1,2],validOrdinal=format==='csv'?4:3;
 let contents:string;
 if(format==='csv'){
  await page.getByLabel('Coluna do identificador (opcional)').fill('4');
  await expect(page.getByLabel('Coluna do identificador (opcional)')).toHaveValue('4');
  contents=`Data;Descrição;Valor;ID\n02/01/2020;Bruto excluído fictício;-10,00;${invalid}\n02/01/2020;Descrição\u0000fictícia;-20,00;id-nulo-ficticio\n02/01/2020;Válida fictícia;-25,00;${valid}`;
 }else{
  await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');
  const tx=(id:string,amount:string)=>`<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20200102<TRNAMT>${amount}<FITID>${id}<MEMO>Bruto fictício</STMTTRN>`;
  contents=`OFXHEADER:100\nVERSION:102\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>000<ACCTID>FICTICIA-LIMITE<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST>${tx(invalid,'-10.00')}${tx(invalid,'-20.00')}${tx(valid,'-25.00')}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
 }
 await upload(page,contents,`limites-ficticios.${format}`);
 await expect(page.getByRole('alert').filter({hasText:'Identificador externo maior que 300 caracteres.'})).toHaveCount(format==='csv'?1:2);
 await expect(page.getByRole('button',{name:'Revisar confirmação',exact:true})).toBeDisabled();
 for(const ordinal of ordinals){
  const decision=page.getByLabel(`Decisão da linha ${ordinal}`);
  expect(await decision.locator('option').evaluateAll(options=>options.map(o=>(o as HTMLOptionElement).value))).toEqual(['review','exclude']);
  await decision.selectOption('exclude');
 }
 await page.getByLabel(`Decisão da linha ${validOrdinal}`).selectOption('expense');
 await consult(page);await expect(page.getByRole('button',{name:'Revisar confirmação',exact:true})).toBeDisabled();
 expect((await api(user,'get_personal_import',{})).items).toHaveLength(0);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
 for(const ordinal of ordinals)await page.getByLabel(`Motivo da linha ${ordinal}`).fill(reason);
 const previewRequest=page.waitForRequest(r=>r.url().endsWith('/rpc/preview_personal_import'));
 await consult(page);const payload=(await previewRequest).postDataJSON().p_data;
 for(const [index,ordinal] of ordinals.entries())expect(payload.rows[index]).toEqual({ordinal,decision:'exclude',reason});
 expect(JSON.stringify(payload).includes(invalid)).toBe(false);expect(JSON.stringify(payload).includes('id-nulo-ficticio')).toBe(false);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
 await confirm(page);
 const batch=(await api(user,'get_personal_import',{})).items[0];expect(batch.rows).toHaveLength(3);
 for(const r of batch.rows.slice(0,2)){expect(r.decision).toBe('exclude');expect(r.reason).toBe(reason);expect(r.entry_id).toBeNull();expect(r.description).toBeNull();expect(r.amount_minor).toBeNull();}
 expect(batch.rows[2].decision).toBe('expense');expect(batch.rows[2].entry_id).toBeTruthy();
 expect(JSON.stringify(batch).includes(invalid)).toBe(false);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('97500');
 // Read persisted canonical payload with this fictitious owner's RLS credentials.
 const login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
 expect(login.ok).toBe(true);const token=(await login.json()).access_token;
 const stored=await fetch(auth.url+`/rest/v1/import_batches?select=request_payload&id=eq.${batch.batch_id}`,{headers:{apikey:auth.publicKey,Authorization:'Bearer '+token}});
 expect(stored.ok).toBe(true);const canonical=(await stored.json())[0].request_payload;
 expect(canonical.rows.slice(0,2)).toEqual(ordinals.map(ordinal=>({ordinal,decision:'exclude',reason})));
 expect(JSON.stringify(canonical).includes(invalid)).toBe(false);
 await upload(page,contents,`limites-ficticios.${format}`);await expect(page.getByLabel(`Decisão da linha ${validOrdinal}`)).toBeVisible();
 for(const ordinal of ordinals){await page.getByLabel(`Decisão da linha ${ordinal}`).selectOption('exclude');await page.getByLabel(`Motivo da linha ${ordinal}`).fill(reason);}
 await page.getByLabel(`Decisão da linha ${validOrdinal}`).selectOption('expense');await consult(page);
 await page.getByLabel(`Decisão da linha ${validOrdinal}`).selectOption('duplicate');await page.getByLabel(`Registro existente da linha ${validOrdinal}`).selectOption(batch.rows[2].entry_id);
 await page.getByRole('button',{name:'Revisar confirmação',exact:true}).click();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();
 await expect(page.getByRole('alert').filter({hasText:'já foi confirmado'})).toBeVisible();
 expect((await api(user,'get_personal_import',{})).items).toHaveLength(1);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('97500');
});
for(const width of [390,1440])test(`S3: CSV, dois Pix, prévia, recibo e desfazer ${width}px`,async({page})=>{
 const {user}=await setup(page,width);await upload(page,'Data;Descrição;Valor\r\n02/01/2020;Pix fictício A;-50,00\r\n02/01/2020;Pix fictício A;-50,00');
 await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await page.getByLabel('Decisão da linha 2').selectOption('expense');await page.getByLabel('Decisão da linha 3').selectOption('expense');await consult(page);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');await accessible(page);
 await page.getByRole('button',{name:'Consultar correspondências',exact:true}).focus();await page.keyboard.press('Tab');await expect(page.getByRole('combobox',{name:'Filtrar revisão'})).toBeFocused();
 if(test.info().project.name==='chromium'){await mkdir('docs/evidencias/s3',{recursive:true});await page.screenshot({path:`docs/evidencias/s3/revisao-${width}.png`,fullPage:true});}
 let lost=false;
 let readLost=false,blockReads=true;
 if(width===1440)await page.route('**/rest/v1/rpc/get_personal_account_snapshot',async route=>{if(blockReads){readLost=true;await route.fulfill({status:503,contentType:'application/json',body:'{"message":"Leitura sintética indisponível"}'});}else await route.continue();});
 if(width===390)await page.route('**/rest/v1/rpc/confirm_personal_import',async route=>{if(!lost){lost=true;const response=await route.fetch();expect(response.status()).toBe(200);await route.abort('connectionfailed');}else await route.continue();});
 if(width===390){await page.getByRole('button',{name:'Revisar confirmação',exact:true}).click();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'repita este mesmo pedido'})).toBeVisible();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();await expect(page.getByRole('heading',{name:'Importação confirmada',exact:true})).toBeVisible();expect(lost).toBe(true);}
 else await confirm(page);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('90000');
 if(width===1440){await expect(page.getByRole('alert').filter({hasText:'Importação confirmada pelo recibo'})).toBeVisible();expect(readLost).toBe(true);blockReads=false;await page.getByRole('button',{name:'Atualizar saldos',exact:true}).click();await expect(page.getByRole('heading',{name:'Importar extrato',exact:true})).toBeVisible();}
 const history=await api(user,'get_personal_import',{});expect(history.items[0].rows).toHaveLength(2);
 await page.getByRole('button',{name:/^Desfazer lote /}).click();await page.getByLabel('Motivo para desfazer').fill('Cancelar importação fictícia');await page.getByRole('button',{name:'Verificar dependências',exact:true}).click();if(width===1440)blockReads=true;await page.getByRole('button',{name:'Confirmar desfazer',exact:true}).click();await expect(page.getByRole('button',{name:/^Desfazer lote /})).toHaveCount(0);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
 if(width===1440){await expect(page.getByRole('alert').filter({hasText:'Lote desfeito pelo recibo'})).toBeVisible();blockReads=false;await page.getByRole('button',{name:'Atualizar saldos',exact:true}).click();await expect(page.getByRole('heading',{name:'Importar extrato',exact:true})).toBeVisible();}
 if(width===1440){await upload(page,'Data;Descrição;Valor\r\n02/01/2020;Pix fictício A;-50,00\r\n02/01/2020;Pix fictício A;-50,00');await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await consult(page);await page.getByRole('checkbox',{name:'Reimportar após desfazer explicitamente'}).check();await page.getByLabel('Decisão da linha 2').selectOption('expense');await page.getByLabel('Decisão da linha 3').selectOption('expense');await confirm(page);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('90000');}
 await page.getByRole('button',{name:'Ativar tema escuro',exact:true}).click();await accessible(page);
 if(test.info().project.name==='chromium')await page.screenshot({path:`docs/evidencias/s3/escuro-${width}.png`});
 await page.getByRole('button',{name:'Ocultar valores',exact:true}).click();await expect(page.locator('.imports .money').filter({hasText:'R$'})).toHaveCount(0);
 if(test.info().project.name==='chromium')await page.screenshot({path:`docs/evidencias/s3/discreto-${width}.png`});
});
test('S3: OFX reconcilia manual e reimportação não duplica; arquivo malformado é recusado',async({page})=>{
 const {user,f}=await setup(page);
 const manual=await api(user,'post_personal_movement',{p_request_id:randomUUID(),p_kind:'expense',p_account_id:f.first_asset_account_id,p_destination_account_id:null,p_amount_minor:'5000',p_effective_on:'2020-01-02',p_description:'Manual Pix fictício',p_category_id:null});
 await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');
 const ofx='OFXHEADER:100\nVERSION:102\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>000<ACCTID>CONTA-FICTICIA<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20200102<TRNAMT>-50.00<FITID>pix-001<MEMO>Pix fictício</STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
 await upload(page,ofx,'ficticio.ofx');await expect(page.getByLabel('Decisão da linha 1')).toBeVisible();await consult(page);await page.getByLabel('Decisão da linha 1').selectOption('link');await page.getByLabel('Registro existente da linha 1').selectOption(manual.entry_id);await confirm(page);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('95000');
 await upload(page,ofx,'ficticio.ofx');await expect(page.getByLabel('Decisão da linha 1')).toBeVisible();await consult(page);await page.getByLabel('Decisão da linha 1').selectOption('duplicate');await page.getByLabel('Registro existente da linha 1').selectOption(manual.entry_id);await page.getByRole('button',{name:'Revisar confirmação',exact:true}).click();await page.getByRole('button',{name:'Confirmar importação',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'já foi confirmado'})).toBeVisible();
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('95000');await page.getByRole('button',{name:'Cancelar e limpar arquivo',exact:true}).click();await upload(page,'<OFX>truncado','ruim.ofx');await expect(page.getByRole('alert').filter({hasText:'Versão OFX'})).toBeVisible();
});
test('S3: regra explícita sugere categoria sem alterar dinheiro',async({page})=>{
 const {user}=await setup(page),observation=await observeRuleInput(page);
 try{
 const cat=await api(user,'create_personal_category',{p_request_id:randomUUID(),p_kind:'expense',p_name:'Academia fictícia'});
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('link',{name:'Lançamentos',exact:true}).click();await page.getByRole('link',{name:'Regras de categorias',exact:true}).click();
 await observation.checkpoint('before-fill');
 await page.getByLabel('Texto da regra').fill('MP *ACADEMIA');
 await observation.checkpoint('after-fill');
 await expect(page.getByLabel('Texto da regra')).toHaveValue('MP *ACADEMIA');
 await observation.checkpoint('value-confirmed');
 await page.getByRole('combobox',{name:'Categoria sugerida',exact:true}).selectOption(cat.category_id);
 await observation.checkpoint('category-selected');await observation.dispose();
 await page.getByRole('button',{name:'Revisar regra',exact:true}).click();await page.getByRole('button',{name:'Confirmar regra',exact:true}).click();await expect(page.getByRole('button',{name:'Editar regra MP *ACADEMIA'})).toBeVisible();
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('link',{name:'Lançamentos',exact:true}).click();await page.getByRole('link',{name:'Importar extrato e consultar lotes'}).click();
 await upload(page,'Data;Descrição;Valor\n02/01/2020;MP *ACADEMIA;-100,00');await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await page.getByLabel('Decisão da linha 2').selectOption('expense');
 await expect(page.getByText(/Sugestão: regra/)).toBeVisible();await page.getByRole('button',{name:'Aceitar sugestão da linha 2'}).click();await expect(page.getByLabel('Categoria da linha 2')).toHaveValue(cat.category_id);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');await consult(page);await confirm(page);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('90000');
 }catch(error){await observation.failure();throw error;}finally{await observation.dispose();}
});

test('S3 P2: CSV sem identidade seguido por OFX e OFX sobreposto mantém uma postagem',async({page})=>{
 // Receipt rendering precedes the post-COMMIT history refresh. Do not start
 // another parser while the previous confirmation still owns its pending guard.
 async function confirmWithHistory(){
  await confirm(page);
  const receipt=await page.getByRole('status').filter({has:page.getByRole('heading',{name:'Importação confirmada',exact:true})}).textContent();
  const batch=receipt?.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  expect(batch).toBeTruthy();
  await expect(page.getByRole('button',{name:`Desfazer lote ${batch!.slice(-8)}`,exact:true})).toBeVisible();
 }
 const {user}=await setup(page);await upload(page,'Data;Descrição;Valor\n02/01/2020;Pix fictício;-50,00');
 await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await page.getByLabel('Decisão da linha 2').selectOption('expense');await consult(page);await confirmWithHistory();
 const original=(await api(user,'get_personal_import',{})).items[0].rows[0].entry_id;
 const ofx='OFXHEADER:100\nVERSION:102\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>000<ACCTID>CONTA-FICTICIA-P2<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20200102<TRNAMT>-50.00<FITID>000-P2<MEMO>Pix fictício</STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
 for(const [index,contents] of [ofx,ofx+'\n'].entries()){
  await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');await upload(page,contents,'sobreposicao-ficticia.ofx');
  const decision=page.getByLabel('Decisão da linha 1');await expect(decision).toBeVisible();await consult(page);
  if(index===1){await expect(page.getByText('Identidade bancária já observada',{exact:true})).toBeVisible();await expect(decision.locator('option[value="expense"]')).toHaveCount(0);}
  await decision.selectOption('duplicate');await page.getByLabel('Registro existente da linha 1').selectOption(original);await confirmWithHistory();
 }
 const history=(await api(user,'get_personal_import',{})).items;expect(history).toHaveLength(3);
 expect(history.flatMap((b:{rows:{entry_id:string}[]})=>b.rows.map(r=>r.entry_id))).toEqual([original,original,original]);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('95000');
});

test('S3: desfazer com correção posterior é recusado sem efeito parcial',async({page})=>{
 const {user}=await setup(page);await upload(page,'Data;Descrição;Valor\n02/01/2020;Despesa fictícia;-50,00');await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await consult(page);await page.getByLabel('Decisão da linha 2').selectOption('expense');await confirm(page);
 const batch=(await api(user,'get_personal_import',{})).items[0];await api(user,'correct_personal_movement',{p_request_id:randomUUID(),p_entry_id:batch.rows[0].entry_id,p_reason:'Correção posterior fictícia',p_replacement:null});
 await page.getByRole('button',{name:/^Desfazer lote /}).click();await page.getByLabel('Motivo para desfazer').fill('Revisar dependência fictícia');await page.getByRole('button',{name:'Verificar dependências',exact:true}).click();await expect(page.getByRole('alert')).toHaveText('Há vínculos ou alterações posteriores incompatíveis. Nenhuma parte foi desfeita.');await expect(page.getByRole('button',{name:'Confirmar desfazer',exact:true})).toHaveCount(0);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');
});

for(const finalDecision of ['expense','link'])test(`S3 P2: trocar ignorar para ${finalDecision} limpa campos e confirma`,async({page})=>{
 const {user,f}=await setup(page);
 const manual=await api(user,'post_personal_movement',{p_request_id:randomUUID(),p_kind:'expense',p_account_id:f.first_asset_account_id,p_destination_account_id:null,p_amount_minor:'5000',p_effective_on:'2020-01-02',p_description:'Manual para troca fictícia',p_category_id:null});
 const category=await api(user,'create_personal_category',{p_request_id:randomUUID(),p_kind:'expense',p_name:'Categoria para troca fictícia'});
 // Reload so the category is available, then exercise fields from all decision families.
 await page.reload();await upload(page,'Data;Descrição;Valor\n02/01/2020;Troca fictícia;-50,00\n02/01/2020;Linha inválida fictícia;inválido');
 const decision=page.getByLabel('Decisão da linha 2');await expect(decision).toBeVisible();
 const invalidDecision=page.getByLabel('Decisão da linha 3');await invalidDecision.selectOption('exclude');
 await page.getByLabel('Motivo da linha 3').fill('Exclusão abandonada');await invalidDecision.selectOption('review');await invalidDecision.selectOption('exclude');
 await expect(page.getByLabel('Motivo da linha 3')).toHaveValue('');await page.getByLabel('Motivo da linha 3').fill('Exclusão revisada');
 await consult(page);
 await decision.selectOption('expense');await page.getByLabel('Categoria da linha 2').selectOption(category.category_id);
 await page.getByRole('checkbox',{name:'Confirmo que esta é uma movimentação distinta dos candidatos'}).check();
 await decision.selectOption('link');await page.getByLabel('Registro existente da linha 2').selectOption(manual.entry_id);
 await decision.selectOption('ignore');await page.getByLabel('Motivo da linha 2').fill('Motivo exclusivo da decisão abandonada');
 await decision.selectOption('expense');await expect(page.getByLabel('Categoria da linha 2')).toHaveValue('');
 await expect(page.getByRole('checkbox',{name:'Confirmo que esta é uma movimentação distinta dos candidatos'})).not.toBeChecked();
 await decision.selectOption('ignore');await expect(page.getByLabel('Motivo da linha 2')).toHaveValue('');
 await page.getByLabel('Motivo da linha 2').fill('Outro motivo abandonado');await decision.selectOption(finalDecision);
 if(finalDecision==='link'){
  await expect(page.getByLabel('Registro existente da linha 2')).toHaveValue('');await page.getByLabel('Registro existente da linha 2').selectOption(manual.entry_id);
 }else await page.getByRole('checkbox',{name:'Confirmo que esta é uma movimentação distinta dos candidatos'}).check();
 const sent=page.waitForRequest(r=>r.url().endsWith('/rpc/confirm_personal_import')&&r.method()==='POST');
 await confirm(page);const submitted=(await sent).postDataJSON().p_data.rows[0];
 expect(submitted.reason).toBeNull();expect(submitted.category_id).toBeNull();expect(submitted.rule_id??null).toBeNull();
 expect(submitted.entry_id).toBe(finalDecision==='link'?manual.entry_id:null);expect(submitted.distinct).toBe(finalDecision==='expense');
 const batch=(await api(user,'get_personal_import',{})).items[0];expect(batch.rows[0].decision).toBe(finalDecision);expect(batch.rows[0].reason).toBeNull();
 expect(batch.rows[1].decision).toBe('exclude');expect(batch.rows[1].reason).toBe('Exclusão revisada');expect(batch.rows[1].amount_minor).toBeNull();
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe(finalDecision==='link'?'95000':'90000');
});

test('S3 D1: OFX recusado no worker não chama importação nem altera lote, diário, recibo ou saldo',async({page})=>{
 const {user}=await setup(page);
 const destination=await api(user,'create_personal_asset_account',{p_request_id:randomUUID(),p_name:'Outro ativo fictício',p_opening_amount_minor:'0',p_opening_on:'2020-01-02'});
 await page.reload();await page.getByRole('combobox',{name:'Conta financeira',exact:true}).selectOption(destination.account_id);
 await page.getByRole('combobox',{name:'Formato',exact:true}).selectOption('ofx');
 async function financialState(){
  const login=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
  expect(login.ok).toBe(true);const token=(await login.json()).access_token;
  const state:Record<string,string[]>={};
  for(const [table,key] of [['import_batches','id'],['import_rows','id'],['import_claims','row_id'],['journal_entries','id'],['journal_lines','id'],['personal_operation_receipts','request_id']]){
   const response=await fetch(`${auth.url}/rest/v1/${table}?select=${key}`,{headers:{apikey:auth.publicKey,Authorization:'Bearer '+token}});
   expect(response.status).toBe(200);const rows=await response.json();expect(Array.isArray(rows)).toBe(true);
   state[table]=rows.map((r:Record<string,string>)=>r[key]).sort();
  }
  return {state,balance:(await api(user,'get_personal_account_snapshot',{})).total_balance_minor};
 }
 const before=await financialState();expect(before.state.import_batches).toEqual([]);expect(before.balance).toBe('100000');
 let importCalls=0,writeCalls=0;page.on('request',request=>{if(/\/rpc\/(?:preview_personal_import|confirm_personal_import|undo_personal_import)$/.test(request.url()))importCalls++;if(/\/rpc\/(?:confirm_personal_import|undo_personal_import)$/.test(request.url()))writeCalls++;});
 const fixture=readFileSync('packages/domain/tests/fixtures/s3-extrato-ficticio.ofx','utf8');
 const body=fixture.slice(fixture.indexOf('<OFX>')).trim();
 function profile(version:string,content:string){return ['102','160'].includes(version)
  ?`OFXHEADER:100\nVERSION:${version}\n${content.replace(/<\/(?:TRNUID|CODE|SEVERITY|CURDEF|BANKID|ACCTID|ACCTTYPE|DTSTART|DTEND|TRNTYPE|DTPOSTED|TRNAMT|FITID|MEMO)>/g,'')}`
  :`<?xml version="1.0"?><?OFX OFXHEADER="200" VERSION="${version}"?>${content}`;}
 for(const version of ['102','160','203','230'])for(const type of ['CREDITLINE','CD','DESCONHECIDO',null]){
  const content=type===null?body.replace('<ACCTTYPE>CHECKING</ACCTTYPE>',''):body.replace('CHECKING',type);
  await upload(page,profile(version,content),'tipo-ficticio.ofx');
  await expect(page.getByRole('alert')).toHaveText('Tipo de conta do extrato ausente ou não suportado. Aceitamos apenas conta corrente (CHECKING), poupança (SAVINGS) ou conta bancária MONEYMRKT.');
  await expect(page.getByRole('button',{name:'Revisar confirmação',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Confirmar importação',exact:true})).toHaveCount(0);
 }
 // The asset destination cannot override the selected statement's liability type.
 const multi=body.replace('CHECKING','CREDITLINE').replace('</OFX>',body.replace('CHECKING','SAVINGS').replace(/^<OFX>|<\/OFX>$/g,'')+'</OFX>');
 await upload(page,profile('230',multi),'duas-contas-ficticias.ofx');
 await expect(page.getByRole('alert')).toHaveText('Tipo de conta do extrato ausente ou não suportado. Aceitamos apenas conta corrente (CHECKING), poupança (SAVINGS) ou conta bancária MONEYMRKT.');
 expect(importCalls).toBe(0);expect(await financialState()).toEqual(before);
 await page.getByLabel('Número do extrato no arquivo').fill('2');await upload(page,profile('230',multi),'duas-contas-ficticias.ofx');
 await expect(page.getByLabel('Decisão da linha 1')).toBeVisible();
 // A importação assistida consulta a prévia sozinha; a prévia não grava nada.
 await expect(page.getByText(/novos lançamentos/)).toBeVisible();expect(importCalls).toBe(1);expect(writeCalls).toBe(0);expect(await financialState()).toEqual(before);
});

test('S3 P2 abertura: vincular e desfazer saldo inicial não cria receita nem segunda abertura',async({page})=>{
 const {user,f}=await setup(page);const csv='Data;Descrição;Valor\n02/01/2020;Abertura fictícia;1000,00';
 const summary=()=>api(user,'get_personal_period_summary',{p_from:'2020-01-02',p_to:'2020-01-02'});
 expect((await summary()).income_minor).toBe('0');await upload(page,csv);await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await consult(page);
 await page.getByLabel('Decisão da linha 2').selectOption('link');
 await expect(page.getByLabel('Registro existente da linha 2').locator(`option[value="${f.opening_entry_id}"]`)).toHaveJSProperty('disabled',false);
 await page.getByLabel('Registro existente da linha 2').selectOption(f.opening_entry_id);await confirm(page);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');expect((await summary()).income_minor).toBe('0');
 expect((await api(user,'get_personal_import',{})).items[0].rows[0].entry_id).toBe(f.opening_entry_id);
 await page.getByRole('button',{name:/^Desfazer lote /}).click();await page.getByLabel('Motivo para desfazer').fill('Desativar vínculo fictício');
 await page.getByRole('button',{name:'Verificar dependências',exact:true}).click();await expect(page.getByText('Somente vínculos serão desativados; nenhuma compensação financeira.',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Confirmar desfazer',exact:true}).click();await expect(page.getByRole('button',{name:/^Desfazer lote /})).toHaveCount(0);
 await upload(page,csv);await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await consult(page);
 await page.getByRole('checkbox',{name:'Reimportar após desfazer explicitamente'}).check();await page.getByLabel('Decisão da linha 2').selectOption('link');
 await page.getByLabel('Registro existente da linha 2').selectOption(f.opening_entry_id);await confirm(page);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('100000');expect((await summary()).income_minor).toBe('0');
});

test('S3 P2 datas próximas: janela por linha, data divergente explicada e criação distinta consciente',async({page})=>{
 const {user,f}=await setup(page);
 const other=await api(user,'create_personal_asset_account',{p_request_id:randomUUID(),p_name:'Outra conta fictícia P2',p_opening_amount_minor:'0',p_opening_on:'2020-01-02'});
 const manual=await api(user,'post_personal_movement',{p_request_id:randomUUID(),p_kind:'expense',p_account_id:f.first_asset_account_id,p_destination_account_id:null,p_amount_minor:'5000',p_effective_on:'2020-01-10',p_description:'Pix manual próximo',p_category_id:null});
 for(const [kind,account,amount] of [['income',f.first_asset_account_id,'6000'],['expense',other.account_id,'7000']])await api(user,'post_personal_movement',{p_request_id:randomUUID(),p_kind:kind,p_account_id:account,p_destination_account_id:null,p_amount_minor:amount,p_effective_on:'2020-01-10',p_description:'Outro movimento fictício',p_category_id:null});
 await upload(page,'Data;Descrição;Valor\n11/01/2020;Pix próximo;-50,00\n10/02/2020;Pix distante;-50,00\n10/01/2020;Sinal oposto;-60,00\n10/01/2020;Outra conta;-70,00');
 await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();await consult(page);
 await page.getByRole('combobox',{name:'Filtrar revisão'}).selectOption('probable');await expect(page.getByLabel('Decisão da linha 2')).toBeVisible();
 await expect(page.getByLabel('Decisão da linha 3')).toHaveCount(0);await expect(page.getByLabel('Decisão da linha 4')).toHaveCount(0);await expect(page.getByLabel('Decisão da linha 5')).toHaveCount(0);
 await page.getByRole('combobox',{name:'Filtrar revisão'}).selectOption('all');
 const near=page.locator('.import-lines > li').filter({has:page.getByRole('heading',{name:'Linha 2: Pix próximo',exact:true})});
 await expect(near.getByText(/Não é possível vincular com datas diferentes/)).toContainText('2020-01-10');
 await page.getByLabel('Decisão da linha 2').selectOption('link');
 const mismatched=page.getByLabel('Registro existente da linha 2').locator(`option[value="${manual.entry_id}"]`);
 await expect(mismatched).toHaveAttribute('disabled','');await expect(mismatched).toHaveJSProperty('disabled',true);await expect(mismatched).toContainText('data divergente');
 await page.getByLabel('Decisão da linha 3').selectOption('link');await expect(page.getByLabel('Registro existente da linha 3').locator(`option[value="${manual.entry_id}"]`)).toHaveCount(0);
 for(const ordinal of [2,3,4,5])await page.getByLabel(`Decisão da linha ${ordinal}`).selectOption('expense');
 let writes=0;page.on('request',r=>{if(r.url().endsWith('/rpc/confirm_personal_import')&&r.method()==='POST')writes++;});
 await page.getByRole('button',{name:'Revisar confirmação',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'Confirme explicitamente'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Confirmar importação',exact:true})).toHaveCount(0);expect(writes).toBe(0);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('94000');
 await near.getByRole('checkbox',{name:'Confirmo que esta é uma movimentação distinta dos candidatos'}).check();await confirm(page);
 expect(writes).toBe(1);expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('71000');
});

test('Fatura do cartão: reconhece o arquivo, importa compras, estorno e pagamento e não duplica ao reimportar',async({page})=>{
 const {user}=await setup(page);
 const snap=await api(user,'get_personal_account_snapshot',{});
 await api(user,'mutate_personal_card',{p_request_id:randomUUID(),p_card_id:null,p_expected_revision:'0',p_action:'create',p_data:{name:'Cartão fictício',closing_day:10,due_day:17,preferred_account_id:snap.accounts[0].id}});
 const bill='date,title,amount\n2026-10-02,Mercado Fictício,"100,00"\n2026-10-03,"Estorno de ""Mercado Fictício"" (Cancelado)","- 20,00"\n2026-10-20,Pagamento recebido,"- 300,00"\n';
 const pickBill=async()=>{await page.getByLabel('Arquivo fictício',{exact:true}).setInputFiles({name:'fatura-ficticia.csv',mimeType:'text/csv',buffer:Buffer.from(bill)});
  await expect(page.getByText('Reconhecido: Fatura do Nubank em CSV.')).toBeVisible();await page.getByRole('button',{name:'Conferir fatura',exact:true}).click();};
 await pickBill();
 await expect(page.getByText('3 para importar')).toBeVisible();
 await page.getByRole('button',{name:'Importar 3 lançamentos',exact:true}).click();
 await expect(page.getByText('3 lançamentos importados.')).toBeVisible();
 // 80 known on the card; the 300 payment also covers 220 from before the app.
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('70000');
 await page.getByRole('button',{name:'Cancelar e limpar arquivo',exact:true}).click();
 await pickBill();
 await expect(page.getByText('0 para importar')).toBeVisible();
 await expect(page.getByText(/Já importada antes/)).toHaveCount(3);
 expect((await api(user,'get_personal_account_snapshot',{})).total_balance_minor).toBe('70000');
});
