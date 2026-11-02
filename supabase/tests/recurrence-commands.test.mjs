import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';

import {fixture,terms,schedule,preview,execute,create,command,view,bank,addition,allocateArgs,tx} from './helpers/recurrence.mjs';

test('M1 C01: COMMIT, grade virtual, replay antigo e divergente sem dinheiro sintético',async()=>{
 const db=await connect();try{
 const f=await fixture(db);const args={p_terms:terms(f),p_schedule:schedule};const p=await preview(db,f,'C01',args);const id=randomUUID();
 const first=await execute(db,f,'C01',args,p,id);assert.equal(first.replayed,false);assert.equal(first.revisions.space,'1');
 assert.equal((await db.query('select count(*)::int n from public.recurrence_occurrences where space_id=$1',[f.space])).rows[0].n,0);
 const again=await execute(db,f,'C01',args,p,id);assert.deepEqual(again,{...first,replayed:true});
 const other={...args,p_terms:{...args.p_terms,name:'Outra intenção'}};
 await assert.rejects(execute(db,f,'C01',other,{...p,review:{...p.review,arguments:{...other,p_expected:p.expected}}},id),{code:'23505',message:'S4_IDEMPOTENCY_CONFLICT'});
 assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,0);
 }finally{await db.end();}
});

test('M1 C02/C14: DF-01 prospectiva preserva versão protegida e recusa direção/natureza individual',async()=>{
 const db=await connect();try{const f=await fixture(db);const made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'2'};
 await command(db,f,'C14',{p_key:key,p_override:{name:'Protegida fictícia'},p_intent:null,p_reason:'Exceção explícita'});
 await command(db,f,'C02',{p_series_id:key.series_id,p_segment_id:key.segment_id,p_from_ordinal:'1',p_terms:{...terms(f),nature:'subscription'},p_reason:'Nova classificação'});
 const rows=(await db.query(`select o.applied_version_id,v.nature from public.recurrence_occurrences o join public.recurrence_versions v on v.space_id=o.space_id and v.id=o.applied_version_id where o.space_id=$1`,[f.space])).rows;
 assert.equal(rows[0].nature,'recurring_bill');
 const ranges=(await db.query('select from_ordinal::text,until_ordinal::text from public.recurrence_version_ranges where space_id=$1 order by from_ordinal',[f.space])).rows;
 assert.deepEqual(ranges,[{from_ordinal:'0',until_ordinal:'1'},{from_ordinal:'1',until_ordinal:null}]);
 await assert.rejects(command(db,f,'C02',{p_series_id:key.series_id,p_segment_id:key.segment_id,p_from_ordinal:'1',p_terms:{...terms(f),direction:'income'},p_reason:'Inversão proibida'}),{code:'55000',message:'S4_STATE_CONFLICT'});
 await assert.rejects(command(db,f,'C14',{p_key:key,p_override:{nature:'subscription'},p_intent:null,p_reason:'Natureza proibida'}),{code:'22023',message:'S4_INVALID_INPUT'});
 }finally{await db.end();}
});
test('M1 C03/C04: novo segmento, pausa/retomada sem catch-up e cancelamento preservam histórico',async()=>{
 const db=await connect();try{const f=await fixture(db);const made=await create(db,f);let series=made.changes.series_id;let segment=made.result.segment_id;
 await command(db,f,'C04',{p_series_id:series,p_segment_id:segment,p_action:'pause',p_from_ordinal:'1',p_until_ordinal:'5',p_reason:'Pausa explícita'});
 await command(db,f,'C04',{p_series_id:series,p_segment_id:segment,p_action:'resume',p_from_ordinal:'3',p_until_ordinal:'5',p_reason:'Retomada explícita'});
 assert.equal((await db.query('select paused_ordinals::text p from public.recurrence_segments where space_id=$1',[f.space])).rows[0].p,'{[1,3)}');
 const next=await command(db,f,'C03',{p_series_id:series,p_segment_id:segment,p_cutoff_on:'2030-07-01',p_schedule:{...schedule,anchor_on:'2030-07-10',starts_on:'2030-07-01'},p_terms:terms(f),p_reason:'Nova âncora'});
 segment=next.result.segment_id;assert.notEqual(segment,made.result.segment_id);
 await command(db,f,'C04',{p_series_id:series,p_segment_id:segment,p_action:'cancel',p_from_ordinal:'2',p_until_ordinal:null,p_reason:'Encerramento explícito'});
 assert.equal((await db.query('select lifecycle from public.recurrence_series where space_id=$1',[f.space])).rows[0].lifecycle,'cancelled');
 assert.equal((await db.query('select count(*)::int n from public.recurrence_occurrences where space_id=$1',[f.space])).rows[0].n,0);
 }finally{await db.end();}
});
test('M1 C05-C09: identidade, D positivo, abatimento, dispensa e reabertura desconhecida',async()=>{
 const db=await connect();try{const f=await fixture(db);const made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 await command(db,f,'C05',{p_key:key,p_adjusted_on:'2030-03-02',p_reason:'Nova data individual'});
 const confirmed=await command(db,f,'C06',{p_key:key,p_mode:'confirm',p_due_minor:'10000',p_reason:'Cobrança confirmada'});
 assert.equal(confirmed.result.decision.due_after_minor,'10000');
 const reduced=await command(db,f,'C08',{p_key:key,p_due_minor:'4000',p_reason:'Redução real do fornecedor',p_supplier_reduction_confirmed:true});
 assert.equal(reduced.result.decision.due_after_minor,'4000');
 await command(db,f,'C07',{p_key:key,p_reason:'Isenção integral do fornecedor',p_supplier_waiver_confirmed:true});
 await command(db,f,'C09',{p_key:key,p_due:{mode:'unknown',amount_minor:null},p_reason:'Fornecedor voltou a cobrar'});
 const o=(await db.query('select nominal_on::text,adjusted_on::text,ordinal::text,due_mode,due_minor,intent from public.recurrence_occurrences where space_id=$1',[f.space])).rows[0];
 assert.deepEqual(o,{nominal_on:'2030-02-28',adjusted_on:'2030-03-02',ordinal:'0',due_mode:'unknown',due_minor:null,intent:'active'});
 assert.equal((await db.query('select count(*)::int n from public.recurrence_events where space_id=$1',[f.space])).rows[0].n,6);
 }finally{await db.end();}
});

test('M1 C10/C11: parcial N→1, ocupação exclusiva, substituição de magnitude e liberação',async()=>{
 const db=await connect();try{const f=await fixture(db);const made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};const fact=await bank(db,f);
 const a=await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id)],{mode:'confirmed',amount_minor:'10000'}));
 let v=await view(db,f,key);assert.equal(v.attendance.state,'partial');assert.equal(v.attendance.confirmed_remaining_minor,'6000');
 const other={...key,ordinal:'1'};
 await assert.rejects(command(db,f,'C10',allocateArgs(other,[addition(f,fact.entry_id,'1000','1')])),{code:'55000',message:'S4_ORIGIN_OCCUPIED'});
 const b=await command(db,f,'C10',allocateArgs(key,[addition(f,fact.entry_id,'10000','1',a.changes.allocation_ids[0])]));
 v=await view(db,f,key);assert.equal(v.attendance.gross_effective_minor,'10000');assert.equal(v.attendance.state,'attended');
 assert.equal((await db.query('select count(*)::int n from public.recurrence_allocation_releases where space_id=$1',[f.space])).rows[0].n,1);
 await command(db,f,'C11',{p_key:key,p_allocation_ids:b.changes.allocation_ids,p_reason:'Liberação explícita'});
 assert.equal((await view(db,f,key)).attendance.gross_effective_minor,'0');
 await command(db,f,'C10',allocateArgs(other,[addition(f,fact.entry_id,'1000','3')]));
 }finally{await db.end();}
});
test('M1 C12: correção financeira invalida atendimento; substituto só por escolha explícita',async()=>{
 const db=await connect();try{const f=await fixture(db);const made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};const fact=await bank(db,f,'4000');
 const args=allocateArgs(key,[addition(f,fact.entry_id)],{mode:'confirmed',amount_minor:'4000'});const p=await preview(db,f,'C10',args,key);const request=randomUUID();
 const a=await execute(db,f,'C10',args,p,request);
 const correction=await tx(db,f.user,async()=>(await db.query('select public.correct_personal_movement($1,$2,$3,$4) r',[randomUUID(),fact.entry_id,'Correção fictícia',{version:1,kind:'expense',account_id:f.account,destination_account_id:null,amount_minor:'3000',effective_on:'2020-01-02',description:'Substituto fictício',category_id:null}])).rows[0].r);
 let v=await view(db,f,key);assert.equal(v.attendance.gross_effective_minor,'0');assert.equal(v.attendance.needs_review,true);
 assert.deepEqual(await execute(db,f,'C10',args,p,request),{...a,replayed:true});
 await command(db,f,'C12',{p_key:key,p_previous_allocation_id:a.changes.allocation_ids[0],p_replacement:addition(f,correction.replacement_entry_id,'3000','0',a.changes.allocation_ids[0]),p_override:{},p_reason:'Escolha do descendente legítimo'});
 v=await view(db,f,key);assert.equal(v.attendance.gross_effective_minor,'3000');assert.equal(v.attendance.confirmed_remaining_minor,'1000');assert.equal(v.attendance.needs_review,false);
 }finally{await db.end();}
});
test('M1 C13: prova LF-02 real, bruto/líquido e invalidação posterior por S2',async()=>{
 const db=await connect();try{const f=await fixture(db);
 const cardCall=async(card,revision,action,data)=>tx(db,f.user,async()=>(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),card,String(revision),action,data])).rows[0].r);
 const card=await cardCall(null,0,'create',{name:'Cartão fictício',closing_day:10,due_day:17});
 const buy=await cardCall(card.card_id,1,'purchase',{amount_minor:'10000',effective_on:'2020-01-02'});
 const invoice=(await tx(db,f.user,()=>db.query("select public.get_personal_cards(p_as_of=>'2020-01-02',p_from=>'2020-01-02') r"))).rows[0].r.cards[0].agenda.invoices[0].id;
 await cardCall(card.card_id,2,'payment',{amount_minor:'3000',effective_on:'2020-01-02',description:'Pagamento parcial real',invoice_id:invoice,account_id:f.account});
 const initial={p_terms:{...terms(f),payment:{medium:'card',account_id:null,card_id:card.card_id}},p_schedule:schedule};
 const made=await execute(db,f,'C01',initial,await preview(db,f,'C01',initial));const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 const a=await command(db,f,'C10',allocateArgs(key,[{origin:{kind:'card_purchase',transaction_id:buy.transaction_id},amount_minor:'10000',expected_origin_revision:'0',replaces_allocation_id:null}],{mode:'confirmed',amount_minor:'10000'}));
 const refund=await cardCall(card.card_id,3,'refund',{amount_minor:'10000',effective_on:'2020-01-02',description:'Devolução real',purchase_root_id:buy.transaction_id});
 assert.equal((await view(db,f,key)).attendance.state,'needs_review');
 await command(db,f,'C13',{p_key:key,p_proofs:[{allocation_id:a.changes.allocation_ids[0],refund_transaction_ids:[refund.transaction_id]}],p_obligation_closed_confirmed:true,p_reason:'Obrigação encerrada pelo fornecedor'});
 let v=await view(db,f,key);assert.equal(v.attendance.state,'closed_by_refund');assert.equal(v.attendance.gross_effective_minor,'10000');assert.equal(v.attendance.net_card_consumption_minor,'0');
 assert.equal((await db.query('select sum(amount_minor)::text amount from public.journal_lines where space_id=$1 and account_id=$2',[f.space,f.account])).rows[0].amount,'-3000');
 await cardCall(card.card_id,4,'correct',{transaction_id:refund.transaction_id,reason:'Estorno registrado incorretamente',replacement:null});
 v=await view(db,f,key);assert.equal(v.attendance.closure_valid,false);assert.equal(v.attendance.state,'needs_review');assert.equal(v.attendance.gross_effective_minor,'10000');
 }finally{await db.end();}
});
test('M1 Q02-Q06: consultas sem DML, paginação completa e exceção fora do mês nominal',async()=>{
 const db=await connect();try{const f=await fixture(db);const made=await create(db,f);const key={series_id:made.changes.series_id,segment_id:made.result.segment_id,ordinal:'0'};
 await command(db,f,'C05',{p_key:key,p_adjusted_on:'2030-03-02',p_reason:'Fevereiro reagendado para março'});
 const read=async(sql,args)=>tx(db,f.user,async()=>(await db.query(sql,args)).rows[0].r);
 const before=(await db.query('select count(*)::int n from public.recurrence_events where space_id=$1',[f.space])).rows[0].n;
 const range={from:'2030-03-01',to:'2030-05-01'};
 const first=await read('select public.get_personal_recurrence_calendar($1,null,$2,null,1) r',[range,{}]);
 assert.equal(first.coverage.interval_evaluation,'complete');assert.equal(first.coverage.page.has_more,true);assert.ok(first.next_cursor);
 assert.equal(first.items[0].adjusted_on,'2030-03-02');assert.deepEqual(first.items[0].key,key);
 const second=await read('select public.get_personal_recurrence_calendar($1,null,$2,$3,1) r',[range,{},first.next_cursor]);
 assert.equal(second.items[0].nominal_on,'2030-03-31');assert.notDeepEqual(second.items[0].key,key);
 const third=await read('select public.get_personal_recurrence_calendar($1,null,$2,$3,1) r',[range,{},second.next_cursor]);
 assert.equal(third.items[0].nominal_on,'2030-04-30');assert.equal(third.coverage.page.has_more,false);assert.equal(third.next_cursor,null);
 const list=await read('select public.get_personal_recurrence_series(null,null,10) r',[]);assert.equal(list.items.length,1);assert.equal(list.items[0].versions.length,1);
 const history=await read('select public.get_personal_recurrence_history($1,null,null,1) r',[key.series_id]);assert.equal(history.items.length,1);assert.equal(history.has_more,true);
 const historyNext=await read('select public.get_personal_recurrence_history($1,null,$2,1) r',[key.series_id,history.next_cursor]);assert.equal(historyNext.items[0].event_type,'occurrence_rescheduled');assert.equal(historyNext.has_more,false);
 assert.deepEqual(await read('select public.get_personal_recurrence_receipt($1) r',[made.request_id]),made);
 assert.equal((await view(db,f,key)).nominal_on,'2030-02-28');
 assert.equal((await db.query('select count(*)::int n from public.recurrence_events where space_id=$1',[f.space])).rows[0].n,before);
 await command(db,f,'C06',{p_key:key,p_mode:'confirm',p_due_minor:'10000',p_reason:'Cobrança efetiva'});
 await assert.rejects(read('select public.get_personal_recurrence_calendar($1,null,$2,$3,1) r',[range,{},first.next_cursor]),{code:'55000',message:'S4_CURSOR_CONFLICT'});
 }finally{await db.end();}
});
