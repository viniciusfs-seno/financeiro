import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';
import {tx,fixture,create,command,bank,addition,allocateArgs} from './helpers/recurrence.mjs';

test('M1 escala controlada: 1/100/500 séries, 90 dias/12 meses, histórico e COMMIT sob SQL 8s',async()=>{
 const db=await connect();try{const local=await readLocalAuth(),user=await createLocalTestUser(local),f=await fixture(db,user.id);
 const login=await fetch(local.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:local.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password}),signal:AbortSignal.timeout(15000)});assert.equal(login.status,200);const token=(await login.json()).access_token;
 const rpc=async(name,body)=>{const r=await fetch(local.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:local.publicKey,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const v=await r.json();assert.equal(r.status,200,`${name}: ${v?.code??r.status}`);return v;};
 let first;const measurements=[];
 for(let i=1;i<=500;i++){
  const made=await create(db,f);first??=made;
  if([1,100,500].includes(i)){
   for(const [label,range] of [['90d',{from:'2030-02-01',to:'2030-05-02'}],['12m',{from:'2030-01-01',to:'2031-01-01'}]]){
    const at=performance.now();const result=await tx(db,f.user,async()=>(await db.query('select public.get_personal_recurrence_calendar($1,null,$2,null,100) r',[range,{financial_state:'pending'}])).rows[0].r);
    const ms=Math.round(performance.now()-at);assert.equal(result.coverage.interval_evaluation,'complete');assert.ok(ms<8000);const measured={series:i,range:label,ms,returned:result.items.length,has_more:result.coverage.page.has_more};measurements.push(measured);console.log('M1 calendar:',JSON.stringify(measured));
   }
  }
 }
 const series=first.changes.series_id,segment=first.result.segment_id;
 // Protected exceptions and accumulated F03/F05; no privileged data cloning.
 for(let i=0;i<12;i++){
  await command(db,f,'C14',{p_key:{series_id:series,segment_id:segment,ordinal:String(i)},p_override:{name:'Protegida de carga'},p_intent:null,p_reason:'Exceção de carga fictícia'});
 }
 const base=(await tx(db,f.user,()=>db.query('select public.get_personal_recurrence_series($1,null,1) r',[series]))).rows[0].r.items[0].versions[0];
 const terms={name:base.name,direction:base.direction,nature:base.nature,payment:{medium:base.medium,account_id:base.expected_account_id,card_id:null},category_id:base.category_id,forecast:{mode:base.value_mode,amount_minor:base.forecast_minor}};
 let maxWriteMs=0;
 for(let i=0;i<12;i++){const at=performance.now();await command(db,f,'C02',{p_series_id:series,p_segment_id:segment,p_from_ordinal:String(i),p_terms:{...terms,name:'Reajuste de carga '+i},p_reason:'Versão prospectiva de carga'});maxWriteMs=Math.max(maxWriteMs,Math.round(performance.now()-at));}
 let currentSegment=segment;
 for(let i=0;i<4;i++){const year=2032+i;const next=await command(db,f,'C03',{p_series_id:series,p_segment_id:currentSegment,p_cutoff_on:`${year}-01-01`,p_schedule:{frequency:'monthly',anchor_on:`${year}-01-10`,starts_on:`${year}-01-01`,ends_before:null},p_terms:terms,p_reason:'Novo segmento prospectivo de carga'});currentSegment=next.result.segment_id;}
 const httpAt=performance.now();const httpCalendar=await rpc('get_personal_recurrence_calendar',{p_range:{from:'2030-01-01',to:'2031-01-01'},p_cutoff:null,p_filters:{financial_state:'pending'},p_cursor:null,p_page_size:100});
 const httpMs=Math.round(performance.now()-httpAt);assert.equal(httpCalendar.coverage.interval_evaluation,'complete');assert.ok(httpMs<8000);measurements.push({series:500,http:'Q03/12m',ms:httpMs,protected:12,segments_in_affected_series:5,max_revise_preview_and_commit_ms:maxWriteMs});
 const additions=[];for(let i=0;i<12;i++){const fact=await bank(db,f,'1000');additions.push(addition(f,fact.entry_id,'1000'));}
 const key={series_id:series,segment_id:segment,ordinal:'0'},args=allocateArgs(key,additions);
 const head=await rpc('get_personal_recurrence_series',{p_series_id:series,p_cursor:null,p_page_size:1}),detail=await rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null});
 const expected={space_revision:head.space_revision,series_revision:detail.revisions.series,occurrence_revision:detail.revisions.occurrence};
 const review=await rpc('preview_personal_recurrence_command',{p_command:'C10',p_arguments:args,p_expected:expected});
 const writeAt=performance.now();const allocated=await rpc('allocate_personal_recurrence_evidence',{p_request_id:randomUUID(),p_expected:expected,p_review:review,...args});const writeMs=Math.round(performance.now()-writeAt);assert.ok(writeMs<8000);
 const footprint=(await db.query('select jsonb_array_length(write_plan)::int n from private.recurrence_operation_manifests where space_id=$1 and request_id=$2',[f.space,allocated.request_id])).rows[0].n;
 measurements.push({http:'C10/12 origins+COMMIT',ms:writeMs,write_plan_rows:footprint});
 const at=performance.now();const history=await tx(db,f.user,()=>db.query('select public.get_personal_recurrence_history($1,null,null,10) r',[series]));assert.equal(history.rows[0].r.items.length,10);
 measurements.push({history_events:30,page:10,ms:Math.round(performance.now()-at)});
 const plan=(await db.query(`explain (analyze,buffers,format json) select id from public.recurrence_occurrences where space_id=$1 and adjusted_on>='2030-01-01' and adjusted_on<'2031-01-01' order by adjusted_on,series_id,segment_id,ordinal limit 100`,[f.space])).rows[0]['QUERY PLAN'][0];
 const nodes=[];function visit(p){nodes.push({node:p['Node Type'],index:p['Index Name']??null,rows:p['Actual Rows'],loops:p['Actual Loops'],shared_hits:p['Shared Hit Blocks']});for(const child of p.Plans??[])visit(child);}visit(plan.Plan);
 console.log('M1 load (synthetic, not full benchmark):',JSON.stringify({measurements,calendar_access:nodes,execution_ms:plan['Execution Time']}));
 }finally{await db.end();}
});
