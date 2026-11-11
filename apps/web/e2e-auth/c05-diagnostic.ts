import type {Page,Request,TestInfo} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
type Phase='before-c06'|'after-c06'|'c06-open-failed'|'teardown';
const active=new WeakMap<Page,{capture:(failure:boolean,phase?:Phase)=>Promise<unknown>;dispose:()=>void}>();
/** Best effort only: a diagnostic must never replace the original assertion error. */
export async function checkpointC05(page:Page,phase:Phase,failure=false){try{return await active.get(page)?.capture(failure,phase);}catch{return undefined;}}
export async function finishC05(page:Page,failure:boolean){const diagnostic=active.get(page);if(!diagnostic)return;active.delete(page);try{await diagnostic.capture(failure);}catch{/* Preserve the test result. */}finally{diagnostic.dispose();}}

/** Allowlisted snapshots; only failures are printed. Never serialize DOM, props, errors or RPC bodies. */
export async function observeC05(page:Page,info:TestInfo,command:'C05'|'C06'='C05'){
 const settings={command,triggerText:command==='C05'?'Reagendar':'Confirmar devido',inputLabel:command==='C05'?'Nova data ajustada':'Novo valor devido confirmado (R$)'};
 const start=performance.now(),rpc:object[]=[],requests=new Map<Request,{at:number;method:string;sequence:number}>();let sequence=0;
 const request=(r:Request)=>{const match=new URL(r.url()).pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);if(!match)return;requests.set(r,{at:performance.now(),method:match[1],sequence:++sequence});rpc.push({event:'start',method:match[1],sequence,ms:Math.round(performance.now()-start)});};
 const finished=async(r:Request)=>{const entry=requests.get(r);if(!entry)return;requests.delete(r);const response=await r.response().catch(()=>null);rpc.push({event:'finished',method:entry.method,sequence:entry.sequence,status:response?.status()??null,duration_ms:Math.round(performance.now()-entry.at)});};
 const failed=(r:Request)=>{const entry=requests.get(r);if(!entry)return;requests.delete(r);rpc.push({event:'failed',method:entry.method,sequence:entry.sequence,duration_ms:Math.round(performance.now()-entry.at)});};
 const pageErrors:object[]=[],checkpoints:object[]=[];let consoleErrors=0,navigations=0,documents=0;
 const error=(e:Error)=>{const m=e.message;pageErrors.push({ms:Math.round(performance.now()-start),type:['Error','TypeError','ReferenceError','RangeError','AbortError'].includes(e.name)?e.name:'other',category:/ResizeObserver/.test(m)?'resize-observer':/Abort|aborted/i.test(m)?'abort':/Maximum call stack|stack size/i.test(m)?'stack-overflow':/closest is not a function/.test(m)?'non-element-target':/__name/.test(m)?'diagnostic-transpilation':/Minified React error/.test(m)?'react':/Cannot read propert|undefined|null/.test(m)?'reference':'unclassified',reactCode:m.match(/Minified React error #(\d+)/)?.[1]??null});};
 const consoleError=(m:{type:()=>string})=>{if(m.type()==='error')consoleErrors++;},navigation=()=>{navigations++;},documentLoaded=()=>{documents++;};
 page.on('request',request);page.on('requestfinished',finished);page.on('requestfailed',failed);page.on('pageerror',error);page.on('console',consoleError);page.on('framenavigated',navigation);page.on('domcontentloaded',documentLoaded);
 await page.addInitScript(({command,triggerText,inputLabel})=>{
  type Hook={memoizedState:unknown;next:Hook|null};
  type Fiber={type:unknown;return:Fiber|null;child:Fiber|null;sibling:Fiber|null;alternate:Fiber|null;memoizedState:Hook|null;memoizedProps?:Record<string,unknown>;stateNode?:{current?:Fiber}};
  const events:object[]=[],instances=new WeakMap<object,number>();let serial=0,last='';
  const record=(event:string)=>{try{const state=snapshot(),signature=JSON.stringify(state);if(event==='commit'&&signature===last)return;last=signature;events.push({event,ms:Math.round(performance.now()),...state});if(events.length>200)events.shift();}catch{events.push({event:'diagnostic-unavailable',ms:Math.round(performance.now())});}};
  const functionHas=(f:Fiber,text:string)=>typeof f.type==='function'&&Function.prototype.toString.call(f.type).includes(text);
  function snapshot(){
   const trigger=[...document.querySelectorAll('button')].find(b=>b.textContent?.trim()===triggerText);
   const dialog=document.querySelector('[role="dialog"]');
   const label=[...dialog?.querySelectorAll('label')??[]].find(l=>[...l.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join('').trim()===inputLabel);
   const control=label?.control,input=control instanceof HTMLInputElement&&dialog?.contains(control)?control:null;
   const heading=dialog?.querySelector('h2')?.textContent;
   const route=location.pathname==='/app/recorrencias/calendario'?'calendar':location.pathname==='/app/recorrencias'?'series':location.pathname==='/app/vencimentos'?'central':location.pathname==='/entrar'?'login':location.pathname==='/app'?'home':'other';
   const dom={route,triggerConnected:!!trigger?.isConnected,dialogs:document.querySelectorAll('[role="dialog"]').length,title:heading===triggerText?command:heading==='Confira a prévia.'?'preview':heading==='Decisão confirmada.'?'receipt':heading?'other':'none',formPresent:!!dialog?.querySelector('form'),labelPresent:!!label,inputPresent:!!input,inputVisible:!!input&&!!(input.getClientRects().length)&&getComputedStyle(input).visibility!=='hidden',inputDisabled:input?input.matches(':disabled'):null,nativeLabelMatches:!!input&&!!label&&[...input.labels??[]].includes(label),focus:document.activeElement===dialog?.querySelector('h2')?'heading':!!input&&document.activeElement===input?'expected-field':document.activeElement&&document.activeElement!==document.body?'other':'none',recoveryVisible:[...document.querySelectorAll('button')].some(b=>b.textContent?.trim()==='Retomar pedido original'&&!!b.getClientRects().length),selectedFebruary:[...document.querySelectorAll('.recurrences p')].some(p=>p.textContent==='Nominal 29/02/2028 · ajustada 29/02/2028 · UTC')};
   // React internals are best-effort diagnostics only, never product assertions.
   // Resolve the current tree and validate the exact known hook layout before reading booleans.
   const element=trigger??dialog;if(!element)return{dom,host:{supported:false}};
   const fiberKey=Object.keys(element).find(k=>k.startsWith('__reactFiber$'));let f=fiberKey?(element as unknown as Record<string,Fiber>)[fiberKey]:null;
   while(f&&!functionHas(f,'Retomar pedido original'))f=f.return;
   if(!f)return{dom,host:{supported:false}};
   const root=(node:Fiber)=>{let p=node;while(p.return)p=p.return;return p;};
   if(root(f).stateNode?.current!==root(f)){if(!f.alternate)return{dom,host:{supported:false}};f=f.alternate;}
   if(root(f).stateNode?.current!==root(f))return{dom,host:{supported:false}};
   const states:unknown[]=[];let hook=f.memoizedState;while(hook&&states.length<20){states.push(hook.memoizedState);hook=hook.next;}
   const pending=states[9] as {current?:unknown}|undefined,controller=states[10] as {current?:AbortController|null}|undefined;
   if(states.length<15||typeof states[4]!=='boolean'||typeof states[6]!=='boolean'||typeof states[8]!=='boolean'||typeof pending?.current!=='boolean'||!controller||!('current' in controller))return{dom,host:{supported:false}};
   if(!instances.has(controller))instances.set(controller,++serial);
   const draft=states[0] as {title?:unknown}|null,commands:string[]=[],stack:Fiber[]=[];if(f.child)stack.push(f.child);let budget=1000;
   while(stack.length&&budget-->0){const child=stack.pop()!;if(functionHas(child,'Nova data ajustada')){const command=child.memoizedProps?.command;if(typeof command==='string'&&/^C(?:0[1-9]|1[0-4])$/.test(command))commands.push(command);}if(child.child)stack.push(child.child);if(child.sibling)stack.push(child.sibling);}
   return{dom,host:{supported:true,instance:instances.get(controller),draft:!!draft,titleC05:draft?.title==='Reagendar',titleExpected:draft?.title===triggerText,visible:states[6],prepared:!!states[1],request:!!states[2],receipt:!!states[3],busy:states[4],dismiss:states[8],pending:pending.current,aborted:controller.current?.signal.aborted??null,formCommands:commands}};
  }
  document.addEventListener('click',e=>{if(e.target instanceof Element&&e.target.closest('button')?.textContent?.trim()===triggerText)record('trigger-click-capture');},true);
  document.addEventListener('click',e=>{if(e.target instanceof Element&&e.target.closest('button')?.textContent?.trim()===triggerText)record('trigger-click-bubble');});
  new MutationObserver(()=>record('commit')).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','aria-hidden','disabled','data-state']});
  (window as unknown as Record<string,unknown>).__financeiroC05Diagnostic={events,snapshot};
 },settings);
 async function capture(failure:boolean,phase:Phase='teardown'){
  let browser:unknown={captureUnavailable:true};try{browser=await page.evaluate(()=>{const d=(window as unknown as {__financeiroC05Diagnostic?:{events:object[];snapshot:()=>object}}).__financeiroC05Diagnostic;return d?{events:d.events,current:d.snapshot()}:{captureUnavailable:true};});}catch{/* Preserve original failure. */}
  if(phase!=='teardown'){const current=(browser as {current?:unknown}).current;checkpoints.push({phase,ms:Math.round(performance.now()-start),navigations,documents,sequence,current:current??{captureUnavailable:true}});if(checkpoints.length>8)checkpoints.shift();}
  const result={command,phase,failure,browser,checkpoints:[...checkpoints],rpc:rpc.slice(-150),pendingRPC:[...requests.values()].map(r=>({method:r.method,sequence:r.sequence,duration_ms:Math.round(performance.now()-r.at)})),pageErrors,consoleErrors,navigations,documents};
  // Auth output directory stays excluded from CI uploads. Only this safe JSON is printed on failure.
  try{await mkdir(info.outputDir,{recursive:true});await writeFile(info.outputPath(phase==='teardown'?'c05-diagnostic.json':`c05-${phase}.json`),JSON.stringify(result,null,2));}catch{/* Diagnostic IO must not change the test result. */}
  if(failure)console.log('C05_SANITIZED_DIAGNOSTIC '+JSON.stringify(result));
  return result;
 }
 const diagnostic={capture,dispose(){page.off('request',request);page.off('requestfinished',finished);page.off('requestfailed',failed);page.off('pageerror',error);page.off('console',consoleError);page.off('framenavigated',navigation);page.off('domcontentloaded',documentLoaded);}};active.set(page,diagnostic);return diagnostic;
}
