import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {evaluateRecurrenceAttendance} from '../../packages/domain/src/recurrence-attendance.ts';
import {connect} from '../../scripts/local-db.mjs';
import {tx,auth,fixture,create,command,preview,execute,view,bank,addition,allocateArgs,terms} from './helpers/recurrence.mjs';

const calendar=(db,f,range,filters={},cursor=null,size=50)=>tx(db,f.user,async()=>(await db.query('select public.get_personal_recurrence_calendar($1,null,$2,$3,$4) r',[range,filters,cursor,size])).rows[0].r);
async function compareDomain(db,f,v,ack=null){
 const minor=x=>x===null?null:BigInt(x);
 const key={spaceId:f.space,seriesId:v.key.series_id,segmentId:v.key.segment_id,ordinal:BigInt(v.key.ordinal)};
 const allocations=v.evidence.map(x=>({id:x.allocation_id,key,originId:x.source.canonical_id,amountMinor:BigInt(x.amount_minor)}));
 const origins=v.evidence.map(({source:s})=>({id:s.canonical_id,spaceId:f.space,kind:s.kind==='bank'?s.direction:'card_purchase',
  signedMinor:BigInt(s.amount_minor)*(s.direction==='income'?1n:-1n),occurredOn:s.effective_on,effective:s.effective,invalidReason:s.effective?null:'financially_invalid',predecessorIds:[],
  refunds:s.refunds.map(r=>({id:r.id,purchaseOriginId:s.canonical_id,amountMinor:BigInt(r.amount_minor),occurredOn:r.effective_on,effective:r.effective,kind:'refund'}))}));
 const proofs=v.closure.requested_event_id?(await db.query('select allocation_id,array_agg(refund_transaction_id order by refund_transaction_id) ids from public.recurrence_refund_proofs where space_id=$1 and closure_event_id=$2 group by allocation_id',[f.space,v.closure.requested_event_id])).rows.map(r=>({allocationId:r.allocation_id,refundIds:r.ids,obligationClosedConfirmed:true,unambiguous:true})):[];
 const oracle=evaluateRecurrenceAttendance({key,direction:v.conditions.direction,medium:v.conditions.payment.medium,
  forecast:{mode:v.forecast.mode,amountMinor:minor(v.forecast.amount_minor)},dueMinor:minor(v.due.amount_minor),intent:v.intent,revisions:[],closureProofs:proofs},
 {financialDay:v.context.financial_day,cutoff:v.context.cutoff,origins,book:{allocations,releases:[]},...(ack?{excessAcknowledgement:{dueMinor:BigInt(ack.due_minor),effectiveMinor:BigInt(ack.effective_minor),allocationIds:ack.allocation_ids}}:{})});
 assert.equal(v.attendance.state,oracle.status);assert.equal(v.attendance.needs_review,oracle.needsReview);
 assert.equal(v.attendance.gross_effective_minor,oracle.effectiveMinor.toString());assert.equal(v.attendance.confirmed_remaining_minor,oracle.confirmedRemainingMinor?.toString()??null);
 assert.equal(v.attendance.estimated_remaining_minor,oracle.estimatedRemainingMinor?.toString()??null);assert.equal(v.attendance.excess_minor,oracle.excessMinor?.toString()??null);
 assert.equal(v.attendance.net_card_consumption_minor,oracle.cardNetMinor?.toString()??null);assert.equal(v.attendance.evidence_meaning,oracle.evidenceMeaning);
}
test('M1 calendário: fingerprint inclui origem fora da primeira página e recusa snapshot financeiro obsoleto',async()=>{
 const db=await connect();try{const f=await fixture(db),made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'1'};
 const fact=await bank(db,f,'4000');await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)],{mode:'confirmed',amount_minor:'4000'}));
 const range={from:'2030-02-01',to:'2030-06-01'},filters={financial_state:'pending'};
 const first=await calendar(db,f,range,filters,null,1);assert.equal(first.items[0].key.ordinal,'0');assert.equal(first.coverage.page.has_more,true);
 const rev=first.space_revision;
 await tx(db,f.user,()=>db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),fact.entry_id,'Neutralizar fato incorreto']));
 await assert.rejects(calendar(db,f,range,filters,first.next_cursor,1),{code:'55000',message:'S4_CURSOR_CONFLICT'});
 const fresh=await calendar(db,f,range,filters);assert.equal(fresh.space_revision,rev);assert.ok(fresh.items.some(x=>x.key.ordinal==='1'&&x.attendance.needs_review));
 }finally{await db.end();}
});
test('M1 calendário: vencidos externos verdadeiros e falsos são provados sem enumerar todo o passado',async()=>{
 const db=await connect();try{const f=await fixture(db);
 const args={p_terms:terms(f),p_schedule:{frequency:'monthly',anchor_on:'2020-01-31',starts_on:'2020-01-01',ends_before:'2020-03-01'}};
 const made=await execute(db,f,'C01',args,await preview(db,f,'C01',args));
 assert.equal((await calendar(db,f,null)).coverage.overdue_outside.exists,true);
 for(const ordinal of ['0','1'])await command(db,f,'C07',{p_key:{series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal},p_reason:'Concessão histórica explícita',p_supplier_waiver_confirmed:true});
 const after=await calendar(db,f,null);assert.equal(after.coverage.overdue_outside.exists,false);assert.equal(after.items.length,0);
 const ancient={p_terms:terms(f),p_schedule:{frequency:'weekly',anchor_on:'1900-01-01',starts_on:'1900-01-01',ends_before:'2020-01-01'}};
 await execute(db,f,'C01',ancient,await preview(db,f,'C01',ancient));
 assert.equal((await calendar(db,f,null)).coverage.overdue_outside.exists,true);
 }finally{await db.end();}
});
test('M1 dinheiro: V=0 não quita; somas acima de MAX_SAFE_INTEGER e excesso permanecem textuais e auditáveis',async()=>{
 const db=await connect();try{const f=await fixture(db);const t={...terms(f),forecast:{mode:'estimated',amount_minor:'0'}};
 const args={p_terms:t,p_schedule:{frequency:'monthly',anchor_on:'2030-01-31',starts_on:'2030-01-01',ends_before:null}};
 const made=await execute(db,f,'C01',args,await preview(db,f,'C01',args));const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 assert.equal((await view(db,f,key)).attendance.state,'pending');
 const adds=[];for(let i=0;i<12;i++){const fact=await bank(db,f,'900000000000000');adds.push(addition(f,fact.entry_id,'900000000000000'));}
 await command(db,f,'C10',allocateArgs(key,adds));
 let v=await view(db,f,key);assert.equal(v.attendance.gross_effective_minor,'10800000000000000');assert.equal(v.due.amount_minor,null);assert.equal(v.attendance.confirmed_remaining_minor,null);assert.notEqual(v.attendance.state,'attended');
 await command(db,f,'C06',{p_key:key,p_mode:'confirm',p_due_minor:'900000000000000',p_reason:'Devido positivo explícito'});
 v=await view(db,f,key);assert.equal(v.attendance.excess_minor,'9900000000000000');assert.equal(v.attendance.needs_review,true);
 assert.equal((await db.query(`select private.s4a_wire('{"before_data":{"row":{"revision":9223372036854775807,"amount_minor":900000000000000}}}'::jsonb) r`)).rows[0].r.before_data.row.revision,'9223372036854775807');
 }finally{await db.end();}
});
test('M1 corte recomposto: D atual não antecipa evidência posterior; histórico preserva D anterior',async()=>{
 const db=await connect();try{const f=await fixture(db),made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const fact=await bank(db,f,'4000');await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)],{mode:'confirmed',amount_minor:'10000'}));
 await command(db,f,'C08',{p_key:key,p_due_minor:'4000',p_reason:'Redução real posterior ao corte',p_supplier_reduction_confirmed:true});
 const before=await view(db,f,key,'2020-01-01');assert.equal(before.due.amount_minor,'4000');assert.equal(before.attendance.gross_effective_minor,'0');assert.equal(before.attendance.confirmed_remaining_minor,'4000');assert.equal(before.context.later_revisions,true);
 const after=await view(db,f,key,'2020-01-02');assert.equal(after.attendance.state,'attended');
 const events=(await tx(db,f.user,()=>db.query('select public.get_personal_recurrence_history($1,$2,null,100) r',[key.series_id,key]))).rows[0].r.items;
 const rebate=events.find(e=>e.event_type==='rebated');const beforeRow=Object.values(rebate.before_data).find(r=>r?.due_mode==='confirmed');const afterRow=Object.values(rebate.after_data).find(r=>r?.due_mode==='confirmed');
 assert.equal(beforeRow.due_minor,'10000');assert.equal(afterRow.due_minor,'4000');
 }finally{await db.end();}
});
test('M1 PostgreSQL: seis consultas rodam em transação READ ONLY; ACL privada e DML permanecem fechados',async()=>{
 const db=await connect();try{const f=await fixture(db),made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const args={p_key:key,p_mode:'confirm',p_due_minor:'10000',p_reason:'Prévia somente leitura'};const p=await preview(db,f,'C06',args,key);
 await db.query('begin read only');await auth(db,f.user);
 for(const [sql,params] of [
  ['select public.preview_personal_recurrence_command($1,$2,$3)',['C06',args,p.expected]],
  ['select public.get_personal_recurrence_series(null,null,1)',[]],
  ['select public.get_personal_recurrence_calendar(null,null,$1,null,1)',[{}]],
  ['select public.get_personal_recurrence_occurrence($1,null)',[key]],
  ['select public.get_personal_recurrence_history($1,null,null,1)',[key.series_id]],
  ['select public.get_personal_recurrence_receipt($1)',[made.request_id]]])await db.query(sql,params);
 await db.query('commit');
 const bad=(await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and (left(p.proname,4)='s4a_' or p.proname='require_s4a_operational_commit')
  and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute'))`)).rows;assert.deepEqual(bad,[]);
 const owner=(await db.query("select rolname,rolsuper,rolbypassrls from pg_roles where rolname=current_user")).rows[0];assert.equal(owner.rolsuper,false);assert.equal(owner.rolbypassrls,true);
 await assert.rejects(calendar(db,f,null,{financial_state:null}),{code:'22023',message:'S4_INVALID_INPUT'});
 }finally{await db.query('rollback');await db.end();}
});

test('M1 V/D/E: dispensa recusa E positivo; abatimento preserva pagamento e excesso exige revisão',async()=>{
 const db=await connect();try{const f=await fixture(db),made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const fact=await bank(db,f,'4000');await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)],{mode:'confirmed',amount_minor:'10000'}));
 await assert.rejects(command(db,f,'C07',{p_key:key,p_reason:'Não pode dispensar pagamento efetivo',p_supplier_waiver_confirmed:true}),{code:'55000',message:'S4_STATE_CONFLICT'});
 await command(db,f,'C08',{p_key:key,p_due_minor:'4000',p_reason:'Fornecedor reduziu a obrigação real',p_supplier_reduction_confirmed:true});
 assert.equal((await view(db,f,key)).attendance.state,'attended');
 await command(db,f,'C06',{p_key:key,p_mode:'revise',p_due_minor:'2000',p_reason:'Revisão abaixo do atendimento'});
 const v=await view(db,f,key);assert.equal(v.attendance.gross_effective_minor,'4000');assert.equal(v.attendance.excess_minor,'2000');assert.equal(v.attendance.state,'excess');assert.equal(v.attendance.needs_review,true);
 assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,1);
 }finally{await db.end();}
});
for(const accepted of [false,true])test(`M1 excesso: reconhecimento explícito=${accepted} não cria crédito nem apaga E`,async()=>{
 const db=await connect();try{const f=await fixture(db),made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const fact=await bank(db,f,'11000');const args={...allocateArgs(key,[addition(f,fact.entry_id,'11000')],{mode:'confirmed',amount_minor:'10000'}),p_accept_excess:accepted};
 const receipt=await command(db,f,'C10',args);let v=await view(db,f,key);assert.equal(v.attendance.gross_effective_minor,'11000');assert.equal(v.attendance.excess_minor,'1000');assert.equal(v.attendance.needs_review,!accepted);assert.equal(v.attendance.state,accepted?'attended':'excess');
 await compareDomain(db,f,v,receipt.result.excess_acknowledgement);
 await command(db,f,'C06',{p_key:key,p_mode:'revise',p_due_minor:'9000',p_reason:'Nova declaração explícita do devido'});
 v=await view(db,f,key);assert.equal(v.attendance.needs_review,true);assert.equal(v.attendance.excess_minor,'2000');await compareDomain(db,f,v,receipt.result.excess_acknowledgement);
 }finally{await db.end();}
});
test('M1 S3: desfazer apenas observação não neutraliza manual nem duplica capacidade econômica',async()=>{
 const db=await connect();try{const f=await fixture(db),made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};const fact=await bank(db,f,'4000');
 const data={version:1,account_id:f.account,file_digest:'b'.repeat(64),source_digest:null,parser:'s3:1:csv',mapping:null,rows:[{ordinal:1,decision:'link',date:'2020-01-02',amount_minor:'-4000',description:'Fato fictício',external_id:'OBS-FICTICIA-M1',entry_id:fact.entry_id,category_id:null,reason:null,distinct:false}]};
 const batch=await tx(db,f.user,async()=>{const snapshot=(await db.query('select public.preview_personal_import($1) r',[data])).rows[0].r;return(await db.query('select public.confirm_personal_import($1,$2) r',[randomUUID(),{...data,snapshot}])).rows[0].r;});
 await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)],{mode:'confirmed',amount_minor:'4000'}));
 await tx(db,f.user,()=>db.query('select public.undo_personal_import($1,$2,$3,false)',[randomUUID(),batch.batch_id,'Desfazer somente observação']));
 const v=await view(db,f,key);assert.equal(v.attendance.gross_effective_minor,'4000');assert.equal(v.attendance.state,'attended');
 assert.equal((await db.query('select count(*)::int n from public.recurrence_origins where space_id=$1',[f.space])).rows[0].n,1);
 assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,1);
 }finally{await db.end();}
});

test('M1 calendário: domínio vazio, datas civis extremas e cancelamento não apagam protegida futura',async()=>{
 const db=await connect();try{const f=await fixture(db);
 const empty={p_terms:terms(f),p_schedule:{frequency:'weekly',anchor_on:'2030-01-07',starts_on:'2030-01-01',ends_before:'2030-01-02'}};
 const p=await preview(db,f,'C01',empty);assert.equal(p.review.dependencies.proposal.finite_slot_count,'0');assert.equal(p.review.dependencies.proposal.first_nominal_on,null);
 await execute(db,f,'C01',empty,p);
 assert.equal((await calendar(db,f,{from:'2030-01-01',to:'2030-02-01'})).items.length,0);
 const made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'5'};
 await command(db,f,'C14',{p_key:key,p_override:{name:'Protegida futura'},p_intent:null,p_reason:'Exceção preservada'});
 await command(db,f,'C04',{p_series_id:key.series_id,p_segment_id:key.segment_id,p_action:'cancel',p_from_ordinal:'1',p_until_ordinal:null,p_reason:'Cancelar só livres'});
 const rows=await calendar(db,f,{from:'2030-07-01',to:'2030-08-01'},{series_ids:[key.series_id]});assert.equal(rows.items.length,1);assert.deepEqual(rows.items[0].key,key);
 const extreme={p_terms:terms(f),p_schedule:{frequency:'yearly',anchor_on:'2028-02-29',starts_on:'9999-01-01',ends_before:null}};
 const far=await execute(db,f,'C01',extreme,await preview(db,f,'C01',extreme));
 const v=await view(db,f,{series_id:far.changes.series_id,segment_id:far.result.segment_id,ordinal:'0'});assert.equal(v.nominal_on,'9999-02-28');
 await assert.rejects(view(db,f,{series_id:far.changes.series_id,segment_id:far.result.segment_id,ordinal:'1'}),{code:'22023',message:'S4_RESOURCE_NOT_AVAILABLE'});
 }finally{await db.end();}
});

test('M1 AT-06: guarda final vê conjunto de A após troca técnica de JWT; segundo comando novo é recusado',async()=>{
 const db=await connect();try{const f=await fixture(db),other=await fixture(db);const made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const args={p_key:key,p_mode:'confirm',p_due_minor:'10000',p_reason:'Confirmação íntegra'};const p=await preview(db,f,'C06',args,key);
 const {invocation}=await import('./helpers/recurrence.mjs');
 await db.query('begin');await auth(db,f.user);await db.query(invocation('C06',args,p));
 await db.query('savepoint second');
 const nextArgs={...args,p_mode:'revise',p_due_minor:'9000'};
 await assert.rejects(db.query(invocation('C06',nextArgs,{expected:p.expected,review:{...p.review,arguments:{...nextArgs,p_expected:p.expected}}})),{code:'0A000',message:'S4_TRANSACTION_UNSUPPORTED'});
 await db.query('rollback to savepoint second');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[other.user]);await db.query('commit');
 assert.equal((await view(db,f,key)).due.amount_minor,'10000');
 }finally{await db.query('rollback');await db.end();}
});

test('M1 ACL: migração decide grants pelo namespace, mesmo quando regprocedure omite private no search_path',async()=>{
 const db=await connect();try{await db.query('begin');await db.query('set local search_path=private,public,extensions');
 const source=readFileSync(new URL('../migrations/20261029161343_s4a_m1_transactional_commands.sql',import.meta.url),'utf8');
 const at=source.lastIndexOf('\ndo $$ declare r record;begin');assert.ok(at>0);const block=source.slice(at);
 await db.query('savepoint unsafe_legacy_acl');
 const old=block.replace("if r.nspname='public'", "if r.signature::text not like 'private.%'");assert.notEqual(old,block);await db.query(old);
 assert.ok((await db.query(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and left(p.proname,4)='s4a_' and has_function_privilege('authenticated',p.oid,'execute')`)).rows[0].n>0);
 await db.query('rollback to savepoint unsafe_legacy_acl');await db.query(block);
 const bad=(await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and left(p.proname,4)='s4a_'
  and (has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('anon',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute'))`)).rows;assert.deepEqual(bad,[]);
 assert.equal((await db.query("select has_function_privilege('authenticated','public.create_personal_recurrence(uuid,jsonb,jsonb,jsonb,jsonb)','execute') ok")).rows[0].ok,true);
 }finally{await db.query('rollback');await db.end();}
});

test('M1 oráculo T1 independente: D desconhecido, parcial/integral/excesso e intenção preservada',async()=>{
 const db=await connect();try{
 for(const due of [null,'10000','4000','2000']){
  const f=await fixture(db),made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};const fact=await bank(db,f,'4000');
  await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)],due?{mode:'confirmed',amount_minor:due}:null));
  await compareDomain(db,f,await view(db,f,key));
  await command(db,f,'C14',{p_key:key,p_override:{},p_intent:'paused',p_reason:'Pausa individual auditada'});await compareDomain(db,f,await view(db,f,key));
  await command(db,f,'C14',{p_key:key,p_override:{},p_intent:'cancelled',p_reason:'Cancelamento individual auditado'});await compareDomain(db,f,await view(db,f,key));
 }
 }finally{await db.end();}
});

test('M1 LF-02: várias compras, alocação parcial, prova explícita e recibo conservam E agregado',async()=>{
 const db=await connect();try{const f=await fixture(db);
 const cc=(card,rev,action,data)=>tx(db,f.user,async()=>(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),card,String(rev),action,data])).rows[0].r);
 const card=await cc(null,0,'create',{name:'Cartão fictício',closing_day:10,due_day:17});
 const a=await cc(card.card_id,1,'purchase',{amount_minor:'2000',effective_on:'2020-01-02'}),b=await cc(card.card_id,2,'purchase',{amount_minor:'3000',effective_on:'2020-01-02'});
 const initial={p_terms:{...terms(f),payment:{medium:'card',account_id:null,card_id:card.card_id}},p_schedule:{frequency:'monthly',anchor_on:'2030-01-31',starts_on:'2030-01-01',ends_before:null}};
 const made=await execute(db,f,'C01',initial,await preview(db,f,'C01',initial));const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const allocated=await command(db,f,'C10',allocateArgs(key,[a,b].map((p,i)=>({origin:{kind:'card_purchase',transaction_id:p.transaction_id},amount_minor:i===0?'1000':'1500',expected_origin_revision:'0',replaces_allocation_id:null}))));
 const partial=await cc(card.card_id,3,'refund',{amount_minor:'1000',effective_on:'2020-01-02',description:'Devolução parcial real',purchase_root_id:a.transaction_id});
 let v=await view(db,f,key);assert.equal(v.attendance.net_card_consumption_minor,null);await compareDomain(db,f,v);
 const remaining=await cc(card.card_id,4,'refund',{amount_minor:'1000',effective_on:'2020-01-02',description:'Restante real',purchase_root_id:a.transaction_id});
 const refundB=await cc(card.card_id,5,'refund',{amount_minor:'3000',effective_on:'2020-01-02',description:'Devolução integral real',purchase_root_id:b.transaction_id});
 v=await view(db,f,key);const proofs=v.evidence.map(e=>({allocation_id:e.allocation_id,refund_transaction_ids:e.source.refunds.map(r=>r.id)}));
 assert.equal(proofs.flatMap(p=>p.refund_transaction_ids).length,3);assert.ok(allocated.changes.allocation_ids.length===2&&partial.transaction_id&&remaining.transaction_id&&refundB.transaction_id);
 const args={p_key:key,p_proofs:proofs,p_obligation_closed_confirmed:false,p_reason:'Destinação ainda não confirmada'};
 await assert.rejects(command(db,f,'C13',args),{code:'55000',message:'S4_EVIDENCE_INVALID'});
 const closed=await command(db,f,'C13',{...args,p_obligation_closed_confirmed:true,p_reason:'Obrigação e destinação confirmadas sem ambiguidade'});
 assert.equal(closed.result.decision.effective_after_minor,'2500');
 v=await view(db,f,key);assert.equal(v.attendance.state,'closed_by_refund');assert.equal(v.attendance.gross_effective_minor,'2500');await compareDomain(db,f,v);
 await command(db,f,'C14',{p_key:key,p_override:{name:'Nome revisado sem retirar LF-02'},p_intent:null,p_reason:'Correção somente da expectativa'});
 v=await view(db,f,key);assert.equal(v.closure.requested_event_id,closed.changes.closure_event_id);assert.equal(v.closure.current_valid,true);await compareDomain(db,f,v);
 const proofCount=(await db.query('select count(*)::int n from public.recurrence_refund_proofs where space_id=$1',[f.space])).rows[0].n;
 await command(db,f,'C11',{p_key:key,p_allocation_ids:allocated.changes.allocation_ids,p_reason:'Liberação explícita das associações'});
 assert.equal((await view(db,f,key)).closure.current_valid,false);
 await command(db,f,'C07',{p_key:key,p_supplier_waiver_confirmed:true,p_reason:'Nova concessão explícita do fornecedor, não equivalência ao refund'});
 v=await view(db,f,key);assert.equal(v.intent,'waived');assert.equal(v.closure.requested_event_id,null);assert.equal(v.attendance.state,'waived');
 assert.equal((await db.query('select count(*)::int n from public.recurrence_refund_proofs where space_id=$1',[f.space])).rows[0].n,proofCount);
 }finally{await db.end();}
});

test('M1 consultas: séries semelhantes não colapsam; cursores Q02 e datas iguais Q03 são estáveis',async()=>{
 const db=await connect();try{const f=await fixture(db);const made=[];for(let i=0;i<3;i++)made.push(await create(db,f));
 let cursor=null;const ids=[];
 do{const r=(await tx(db,f.user,()=>db.query('select public.get_personal_recurrence_series(null,$1,1) r',[cursor]))).rows[0].r;ids.push(r.items[0].id);cursor=r.next_cursor;}while(cursor);
 assert.deepEqual(ids,made.map(m=>m.changes.series_id).sort());assert.equal(new Set(ids).size,3);
 const key={series_id:made[0].changes.series_id,segment_id:made[0].result.segment_id,ordinal:'0'};
 await command(db,f,'C05',{p_key:key,p_adjusted_on:'2030-03-31',p_reason:'Mesma data de outro slot, outra identidade'});
 const range={from:'2030-03-01',to:'2030-04-01'},filters={series_ids:[key.series_id]};
 const first=await calendar(db,f,range,filters,null,1),second=await calendar(db,f,range,filters,first.next_cursor,1);
 assert.equal(first.items[0].adjusted_on,'2030-03-31');assert.equal(second.items[0].adjusted_on,'2030-03-31');assert.notDeepEqual(first.items[0].key,second.items[0].key);assert.equal(second.next_cursor,null);
 await assert.rejects(tx(db,f.user,()=>db.query('select public.get_personal_recurrence_series(null,null,0)')),{code:'22023',message:'S4_INVALID_INPUT'});
 }finally{await db.end();}
});

test('M1 API de comando: Review adulterada não autoriza capacidade extra nem dispensa com E positivo',async()=>{
 const db=await connect();try{const f=await fixture(db),made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'},fact=await bank(db,f,'4000');
 const args=allocateArgs(key,[addition(f,fact.entry_id)]);const p=await preview(db,f,'C10',args,key);const over={...args,p_allocations:[addition(f,fact.entry_id,'4001')]};
 await assert.rejects(execute(db,f,'C10',over,{...p,review:{...p.review,arguments:{...over,p_expected:p.expected}}}),{code:'55000',message:'S4_CAPACITY_EXCEEDED'});
 await execute(db,f,'C10',args,p);
 const confirm={p_key:key,p_mode:'confirm',p_due_minor:'4000',p_reason:'Confirmar D'};const reviewed=await preview(db,f,'C06',confirm,key);
 const waiver={p_key:key,p_reason:'Proposta adulterada',p_supplier_waiver_confirmed:true};
 await assert.rejects(execute(db,f,'C07',waiver,{expected:reviewed.expected,review:{...reviewed.review,command:'C07',arguments:{...waiver,p_expected:reviewed.expected}}}),{code:'55000',message:'S4_STATE_CONFLICT'});
 assert.equal((await view(db,f,key)).attendance.gross_effective_minor,'4000');
 }finally{await db.end();}
});
