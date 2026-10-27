import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { connect } from '../../scripts/local-db.mjs';

const day='2020-01-02';
async function identity(db,actor,role='authenticated'){await db.query(`set local role ${role}`);await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor??'']);}
async function fixture(db){await db.query('reset role');const actor=randomUUID();await db.query('insert into auth.users(id) values($1)',[actor]);await identity(db,actor);
 return {actor,...(await db.query('select public.complete_personal_onboarding($1,$2,$3,$4,$5,$6) v',[randomUUID(),'S3 fictício','UTC','Conta fictícia','100000',day])).rows[0].v};}
const row=(ordinal=1,extra={})=>({ordinal,decision:'expense',date:day,amount_minor:'-5000',description:'Pix fictício',external_id:null,entry_id:null,category_id:null,reason:null,distinct:false,...extra});
const data=(f,rows=[row()],extra={})=>({version:1,account_id:f.first_asset_account_id,file_digest:'a'.repeat(64),source_digest:'b'.repeat(64),parser:'s3:1:csv',mapping:null,rows,...extra});
async function preview(db,d){return (await db.query('select public.preview_personal_import($1) v',[d])).rows[0].v;}
async function confirm(db,d,id=randomUUID()){return (await db.query('select public.confirm_personal_import($1,$2) v',[id,d])).rows[0].v;}
async function prepared(db,d){return {...d,snapshot:await preview(db,d)};}
async function undo(db,batch,id=randomUUID(),reason='Desfazer fictício',preview=false){return (await db.query('select public.undo_personal_import($1,$2,$3,$4) v',[id,batch,reason,preview])).rows[0].v;}
async function balance(db){return (await db.query('select public.get_personal_account_snapshot() v')).rows[0].v.total_balance_minor;}
async function rejected(db,fn,detail){await db.query('savepoint expected');try{await assert.rejects(fn,e=>!detail||e.detail===detail);}finally{await db.query('rollback to savepoint expected');}}
function scenario(name,fn){test('S3: '+name,async()=>{const db=await connect();try{await db.query('begin');const f=await fixture(db);await fn(db,f);await db.query('set constraints all immediate');}finally{await db.query('rollback');await db.end();}});}

for(const parser of ['csv','ofx:102','ofx:160','ofx:203','ofx:230'])scenario(`auditoria datas ${parser}: rejeição informa só contexto autorizado e ordinais; exclusão e replay`,async(db,f)=>{
 const {today,tomorrow}=(await db.query("select (statement_timestamp() at time zone 'UTC')::date::text today,((statement_timestamp() at time zone 'UTC')::date+1)::text tomorrow")).rows[0];
 for(const decision of ['ignore','review','income','expense','link','duplicate']){
  const payload=data(f,[row(1,{date:today,amount_minor:'-1000'}),row(2,{decision,date:tomorrow,entry_id:['link','duplicate'].includes(decision)?randomUUID():null,amount_minor:decision==='income'?'2500':'-2500',external_id:'FUTURO-NAO-EXIBIR',reason:decision==='ignore'?'Ignorar fictício':null})],{parser:'s3:1:'+parser});
  for(const call of [()=>preview(db,payload),()=>confirm(db,{...payload,snapshot:{}})]){
   let error;await rejected(db,async()=>{try{return await call();}catch(e){error=e;throw e;}},'INVALID_INPUT');
   assert.deepEqual(JSON.parse(error.hint),{version:1,code:'IMPORT_FUTURE_ROWS',space_id:f.space_id,account_id:f.first_asset_account_id,timezone:'UTC',as_of:today,ordinals:[2]});
   assert.equal(error.hint.includes('FUTURO-NAO-EXIBIR'),false);
  }
 }
 for(const reason of [null,'',' '])await rejected(db,()=>preview(db,data(f,[row(2,{decision:'exclude',date:tomorrow,reason})])),'INVALID_INPUT');
 assert.equal((await db.query('select count(*) from public.import_batches')).rows[0].count,'0');assert.equal(await balance(db),'100000');
 const reason='Excluir previsão fictícia';
 const payload=await prepared(db,data(f,[row(1,{date:today,amount_minor:'-1000'}),row(2,{decision:'exclude',date:tomorrow,external_id:'FUTURO-NAO-PERSISTIR',reason}),row(3,{date:day,amount_minor:'-2000'})],{parser:'s3:1:'+parser}));
 const receipt=await confirm(db,payload);assert.equal(await balance(db),'97000');
 assert.equal((await confirm(db,payload,receipt.batch_id)).replayed,true);assert.equal(await balance(db),'97000');
 const canonical=(await db.query('select request_payload from public.import_batches where id=$1',[receipt.batch_id])).rows[0].request_payload;
 assert.deepEqual(canonical.rows[1],{ordinal:2,decision:'exclude',reason});assert.equal(JSON.stringify({canonical,receipt}).includes('FUTURO-NAO-PERSISTIR'),false);
 assert.equal(receipt.rows[1].entry_id,null);assert.equal(receipt.rows[1].amount_minor,null);assert.equal(receipt.rows[1].date,null);
 const stored=(await db.query('select external_id,description,effective_on from public.import_rows where batch_id=$1 and ordinal=2',[receipt.batch_id])).rows[0];assert.deepEqual(stored,{external_id:null,description:null,effective_on:null});
 const summary=(await db.query('select public.get_personal_period_summary($1,$2) v',[day,today])).rows[0].v;assert.equal(summary.income_minor,'0');assert.equal(summary.expense_minor,'3000');
 const entries=(await db.query('select count(*) from public.journal_entries')).rows[0].count;
 const only=await confirm(db,await prepared(db,data(f,[row(7,{decision:'exclude',date:tomorrow,reason})],{file_digest:'c'.repeat(64)})));
 assert.equal(only.rows[0].entry_id,null);assert.equal(await balance(db),'97000');
 assert.equal((await db.query('select count(*) from public.journal_entries')).rows[0].count,entries);
});

scenario('auditoria fuso: avanço e retrocesso do dia financeiro revalidam o servidor, nunca relógio do cliente',async(db,f)=>{
 const dates=(await db.query("select (statement_timestamp() at time zone 'Etc/GMT+12')::date::text old_day,(statement_timestamp() at time zone 'Pacific/Kiritimati')::date::text new_day")).rows[0];
 assert.ok(dates.new_day>dates.old_day);
 const zone=async value=>{await db.query('reset role');await db.query('update public.financial_spaces set timezone=$1 where id=$2',[value,f.space_id]);await identity(db,f.actor);};
 await zone('Pacific/Kiritimati');const payload=await prepared(db,data(f,[row(1,{date:dates.new_day})]));
 await zone('Etc/GMT+12');let error;await rejected(db,async()=>{try{await confirm(db,payload);}catch(e){error=e;throw e;}},'INVALID_INPUT');
 const hint=JSON.parse(error.hint);assert.equal(hint.timezone,'Etc/GMT+12');assert.equal(hint.as_of,dates.old_day);assert.deepEqual(hint.ordinals,[1]);
 assert.equal(await balance(db),'100000');
 await zone('Pacific/Kiritimati');const receipt=await confirm(db,await prepared(db,payload));assert.equal(await balance(db),'95000');
 // A completed request replays before checking the now changed timezone/day.
 await zone('Etc/GMT+12');assert.equal((await confirm(db,payload,receipt.batch_id)).replayed,true);
});

scenario('auditoria prévia: excluir candidata muda snapshot e exige revisão; linhas independentes preservadas',async(db,f)=>{
 await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),'expense',f.first_asset_account_id,null,'5000',day,'Manual fictício',null]);
 const initial=await prepared(db,data(f,[row(1,{distinct:true}),row(2,{amount_minor:'-7777'})]));assert.equal(initial.snapshot.candidates.length,1);
 const changed={...initial,rows:[{ordinal:1,decision:'exclude',reason:'Excluir conscientemente'},initial.rows[1]]};
 await rejected(db,()=>confirm(db,changed),'IMPORT_REVIEW_CONFLICT');assert.equal(await balance(db),'95000');
 const fresh=await prepared(db,changed);assert.equal(fresh.snapshot.candidates.length,0);
 const receipt=await confirm(db,fresh);assert.equal(receipt.rows[0].entry_id,null);assert.equal(await balance(db),'87223');
});

scenario('auditoria identidade histórica: substituto efetivo não autoriza segunda postagem do mesmo FITID',async(db,f)=>{
 const original=await confirm(db,await prepared(db,data(f,[row()],{source_digest:null})));
 const entry=original.rows[0].entry_id;
 const observation=await confirm(db,await prepared(db,data(f,[row(1,{decision:'duplicate',entry_id:entry,external_id:'FITID-CORRIGIDO'})],{file_digest:'c'.repeat(64)})));
 await undo(db,observation.batch_id);
 let current=entry;
 for(let i=0;i<2;i++)current=(await db.query('select public.correct_personal_movement($1,$2,$3,$4) v',[randomUUID(),current,'Substituir sem alterar o fato fictício',{version:1,kind:'expense',account_id:f.first_asset_account_id,destination_account_id:null,category_id:null,amount_minor:'5000',effective_on:day,description:'Pix fictício'}])).rows[0].v.replacement_entry_id;
 assert.equal(await balance(db),'95000');
 const overlap=data(f,[row(1,{external_id:'FITID-CORRIGIDO',distinct:true})],{file_digest:'d'.repeat(64)});
 await rejected(db,async()=>confirm(db,await prepared(db,overlap)),'IMPORT_IDENTITY_CONFLICT');
 assert.equal(await balance(db),'95000');
 const linked=await confirm(db,await prepared(db,{...overlap,file_digest:'e'.repeat(64),rows:[row(1,{decision:'link',entry_id:current,external_id:'FITID-CORRIGIDO'})]}));
 assert.equal(linked.rows[0].entry_id,current);assert.equal(await balance(db),'95000');await undo(db,linked.batch_id);
 await db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),current,'Neutralizar a cadeia fictícia']);
 const recreated=await confirm(db,await prepared(db,{...overlap,file_digest:'c'.repeat(64),reimport_of:observation.batch_id}));
 assert.notEqual(recreated.rows[0].entry_id,entry);assert.equal(await balance(db),'95000');
});

scenario('auditoria identidade histórica S2: pagamento substituto efetivo não vira despesa com o mesmo FITID',async(db,f)=>{
 const card=(await db.query('select public.mutate_personal_card($1,null,$2,$3,$4) v',[randomUUID(),'0','create',{name:'Cartão fictício auditoria',closing_day:10,due_day:17}])).rows[0].v.card_id;
 await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5)',[randomUUID(),card,'1','purchase',{amount_minor:'30000',effective_on:day,description:'Compra fictícia'}]);
 const invoice=(await db.query('select public.get_personal_cards(p_as_of=>$1,p_from=>$1) v',[day])).rows[0].v.cards[0].agenda.invoices[0].id;
 const body={amount_minor:'15000',effective_on:day,description:'Pagamento fictício',invoice_id:invoice,account_id:f.first_asset_account_id};
 const payment=(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) v',[randomUUID(),card,'2','payment',body])).rows[0].v;
 const entry=(await db.query('select entry_id from public.card_transactions where id=$1',[payment.transaction_id])).rows[0].entry_id;
 const observation=await confirm(db,await prepared(db,data(f,[row(1,{decision:'link',entry_id:entry,amount_minor:'-15000',external_id:'FITID-PAGAMENTO'})])));
 await undo(db,observation.batch_id);
 const corrected=(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) v',[randomUUID(),card,'3','correct',{transaction_id:payment.transaction_id,reason:'Substituir pagamento fictício',replacement:{kind:'payment',...body}}])).rows[0].v;
 assert.equal(await balance(db),'85000');
 await rejected(db,async()=>confirm(db,await prepared(db,data(f,[row(1,{amount_minor:'-15000',external_id:'FITID-PAGAMENTO',distinct:true})],{file_digest:'c'.repeat(64)}))),'IMPORT_IDENTITY_CONFLICT');
 assert.equal(await balance(db),'85000');
 const substitute=(await db.query('select entry_id from public.card_transactions where id=$1',[corrected.transaction_id])).rows[0].entry_id;
 const linked=await confirm(db,await prepared(db,data(f,[row(1,{decision:'link',entry_id:substitute,amount_minor:'-15000',external_id:'FITID-PAGAMENTO'})],{file_digest:'d'.repeat(64)})));
 assert.equal(linked.rows[0].entry_id,substitute);assert.equal(await balance(db),'85000');
});

scenario('auditoria mapping: enums têm tipo textual e índices seguem fronteiras do parser',async(db,f)=>{
 for(const mapping of [{delimiter:null},{delimiter:0},{decimal:null},{dateFormat:null},{encoding:null},{date:64},{description:64},{amount:64},{credit:64},{debit:64},{id:64},{header:10000}]){
  await rejected(db,()=>preview(db,data(f,[row()],{mapping})),'INVALID_INPUT');
 }
 for(const mapping of [{header:9998,date:62},{header:9999,date:63},{delimiter:';',decimal:',',dateFormat:'br',encoding:'utf-8',invert:false}])await preview(db,data(f,[row()],{mapping}));
});

scenario('auditoria JSON e limites: desconhecidos, nulidade, 499/500/501 e payload 2 MiB -1/0/+1',async(db,f)=>{
 for(const payload of [{...data(f),unknown:true},data(f,[{...row(),unknown:true}]),data(f,[row()],{mapping:{unknown:true}}),data(f,[]),data(f,null),data(f,[null]),data(f,[row(),row()])])await rejected(db,()=>preview(db,payload),'INVALID_INPUT');
 for(const n of [499,500,501]){
  const payload=data(f,Array.from({length:n},(_,i)=>({ordinal:i+1,decision:'exclude',reason:'Excluir fictício'})));
  if(n<=500)await preview(db,payload);else await rejected(db,()=>preview(db,payload),'INVALID_INPUT');
 }
 const payload=data(f,[row(1,{decision:'exclude',reason:'Excluir fictício',description:''})]);
 const base=Number((await db.query('select octet_length($1::jsonb::text) n',[payload])).rows[0].n);
 for(const delta of [-1,0,1]){
  const candidate={...payload,rows:[{...payload.rows[0],description:'x'.repeat(2097152-base+delta)}]};
  assert.equal((await db.query('select octet_length($1::jsonb::text) n',[candidate])).rows[0].n,2097152+delta);
  if(delta<=0)await preview(db,candidate);else await rejected(db,()=>preview(db,candidate),'INVALID_INPUT');
 }
 assert.equal(await balance(db),'100000');
});

scenario('auditoria hint e helper: A/B/anônimo e schema privado não expõem contexto financeiro alheio',async(db,a)=>{
 const b=await fixture(db);const foreign=data(a,[row(1,{date:'2099-01-01'})]);
 let error;await rejected(db,async()=>{try{await preview(db,foreign);}catch(e){error=e;throw e;}},'RESOURCE_NOT_AVAILABLE');assert.equal(error.hint,undefined);
 await rejected(db,()=>db.query('select * from private.import_identity_entries($1,$2)',[a.space_id,randomUUID()]));
 await identity(db,b.actor,'anon');await rejected(db,()=>preview(db,foreign));
 await rejected(db,()=>db.query('select * from private.import_identity_entries($1,$2)',[a.space_id,randomUUID()]));
 await identity(db,b.actor);
});

for(const operation of ['correção','categoria'])for(const first of ['manual','importação'])test(`S3 auditoria concorrência: ${operation}, ${first} primeiro, locks reais sem deadlock`,async()=>{
 const setup=await connect();let f,payload,entry,category;
 try{
  await setup.query('begin');f=await fixture(setup);
  entry=(await setup.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8) v',[randomUUID(),'expense',f.first_asset_account_id,null,'5000',day,'Manual fictício da auditoria',null])).rows[0].v.entry_id;
  category=(await setup.query('select public.create_personal_category($1,$2,$3) v',[randomUUID(),'expense','Categoria fictícia da auditoria'])).rows[0].v.category_id;
  payload=await prepared(setup,data(f,[row(1,{decision:'link',entry_id:entry,external_id:'FITID-CONCORRENTE'})]));await setup.query('commit');
 }finally{await setup.end();}
 const a=await connect(),b=await connect();
 const manual=db=>operation==='correção'?db.query('select public.correct_personal_movement($1,$2,$3,null) v',[randomUUID(),entry,'Neutralizar fictício']):db.query('select public.classify_personal_movement($1,$2,$3,$4,$5) v',[randomUUID(),entry,category,'1','Reclassificar fictício']);
 try{
  await a.query('begin');await identity(a,f.actor);await b.query('begin');await identity(b,f.actor);
  const pid=(await b.query('select pg_backend_pid() pid')).rows[0].pid;
  let receipt;if(first==='manual')await manual(a);else receipt=await confirm(a,payload);
  const pending=(first==='manual'?confirm(b,payload):manual(b)).then(async value=>{await b.query('commit');return {value};},async error=>{await b.query('rollback');return {error};});
  await a.query('reset role');let waiting=false;
  for(let i=0;i<50;i++){waiting=(await a.query("select wait_event_type='Lock' waiting from pg_stat_activity where pid=$1",[pid])).rows[0]?.waiting;if(waiting)break;await new Promise(resolve=>setTimeout(resolve,20));}
  assert.equal(waiting,true,'Operação espera o lock compartilhado correto');await a.query('commit');const result=await pending;
  if(first==='manual')assert.equal(result.error?.detail,'IMPORT_REVIEW_CONFLICT');else assert.equal(result.error,undefined);
  await a.query('begin');await identity(a,f.actor);
  assert.equal(await balance(a),operation==='correção'?'100000':'95000');
  if(receipt){const undone=await undo(a,receipt.batch_id);assert.deepEqual(undone.effects,[]);assert.equal(await balance(a),operation==='correção'?'100000':'95000');}
  assert.equal((await a.query('select count(*) from public.import_batches')).rows[0].count,first==='manual'?'0':'1');await a.query('rollback');
 }finally{await a.query('rollback');await b.query('rollback');await a.end();await b.end();}
});

scenario('P2 ID longo: servidor recusa sem exclusão e persiste só metadados mínimos da excluída',async(db,f)=>{
 const valid='😀'.repeat(300),invalid=valid+'x',reason='Excluir identificador fictício inválido';
 assert.equal((await db.query('select char_length($1)::integer n',[valid])).rows[0].n,300);
 assert.equal((await db.query('select char_length($1)::integer n',[invalid])).rows[0].n,301);
 for(const decision of ['review','expense','ignore']){
  const bad=data(f,[row(1,{decision,external_id:invalid,reason:decision==='ignore'?'Ignorar fictício':null})]);
  await rejected(db,()=>preview(db,bad),'INVALID_INPUT');await rejected(db,()=>confirm(db,{...bad,snapshot:{}}),'INVALID_INPUT');
 }
 assert.equal(await balance(db),'100000');assert.equal((await db.query('select count(*) from public.import_batches')).rows[0].count,'0');
 const d=await prepared(db,data(f,[row(1,{decision:'exclude',external_id:invalid,description:'Conteúdo bruto excluído fictício',reason}),row(2,{external_id:valid,amount_minor:'-2500',description:'Linha válida fictícia'})],{parser:'s3:1:ofx:102'}));
 const receipt=await confirm(db,d);assert.equal(await balance(db),'97500');
 const canonical=(await db.query('select request_payload from public.import_batches where id=$1',[receipt.batch_id])).rows[0].request_payload;
 assert.deepEqual(canonical.rows[0],{ordinal:1,decision:'exclude',reason});
 const excluded=(await db.query('select * from public.import_rows where batch_id=$1 and ordinal=1',[receipt.batch_id])).rows[0];
 for(const key of ['effective_on','amount_minor','description','external_id','entry_id','line_id','posting_request'])assert.equal(excluded[key],null,key);
 assert.equal(receipt.rows[0].description,null);assert.equal(receipt.rows[0].entry_id,null);
 assert.equal(JSON.stringify({canonical,receipt,excluded}).includes(invalid),false);
 assert.equal(JSON.stringify({canonical,receipt}).includes('Conteúdo bruto excluído fictício'),false);
 assert.equal((await db.query('select count(*) from public.journal_entries')).rows[0].count,'2');
 assert.deepEqual((await db.query('select external_id from public.import_claims')).rows.map(r=>r.external_id),[valid]);
 assert.equal((await confirm(db,d,receipt.batch_id)).replayed,true);
 const overlap=data(f,[row(1,{decision:'duplicate',entry_id:receipt.rows[1].entry_id,external_id:valid,amount_minor:'-2500',description:'Linha válida fictícia'})],{file_digest:'c'.repeat(64),parser:'s3:1:ofx:102'});
 await confirm(db,await prepared(db,overlap));assert.equal(await balance(db),'97500');
 await rejected(db,async()=>confirm(db,await prepared(db,{...overlap,file_digest:'d'.repeat(64),rows:[row(1,{external_id:valid,amount_minor:'-2500',description:'Linha válida fictícia',distinct:true})]})),'IMPORT_IDENTITY_CONFLICT');
});

scenario('S3 fronteiras RPC: descrição, data, valor e ordinal preservam limites e tipos',async(db,f)=>{
 for(const change of [{description:'😀'.repeat(301)},{description:null},{description:123},{date:null},{date:'2020-1-2'},{date:'1899-12-31'},
  {amount_minor:-5000},{amount_minor:'0'},{amount_minor:'-900000000000001'},{ordinal:'1'},{ordinal:0},{ordinal:10001}]){
  const bad=data(f,[row(1,change)]);await rejected(db,()=>preview(db,bad),'INVALID_INPUT');
 }
 for(const change of [{description:'😀'.repeat(300)},{description:''},{date:'1900-01-01'},{amount_minor:'-900000000000000'},{ordinal:9999},{ordinal:10000}])await preview(db,data(f,[row(1,change)]));
 assert.equal(await balance(db),'100000');
});

for(const decision of ['ignore','exclude'])scenario(`S3 fronteiras motivo ${decision}: texto Unicode 1..300, sem coerção de tipos`,async(db,f)=>{
 for(const reason of [17,true,{},[],null,'',' ','x'.repeat(301),'😀'.repeat(301)]){
  const bad=data(f,[row(1,{decision,reason})]);await rejected(db,()=>preview(db,bad),'INVALID_INPUT');
  await rejected(db,()=>confirm(db,{...bad,snapshot:{}}),'INVALID_INPUT');
 }
 await preview(db,data(f,[row(1,{decision,reason:'😀'.repeat(299)})]));
 const reason='😀'.repeat(300),d=await prepared(db,data(f,[row(1,{decision,reason})]));
 const receipt=await confirm(db,d);assert.equal(receipt.rows[0].reason,reason);assert.equal(await balance(db),'100000');
});

scenario('P2 abertura: candidata efetiva, vínculo, replay, identidade histórica e desfazer sem receita',async(db,f)=>{
 const opening=(await db.query("select id from public.journal_entries where space_id=$1 and kind='opening'",[f.space_id])).rows[0].id;
 const summary=async()=>(await db.query('select public.get_personal_period_summary($1,$1) v',[day])).rows[0].v;
 const before=await summary(),journal=(await db.query('select count(*) from public.journal_entries')).rows[0].count;
 const d=await prepared(db,data(f,[row(1,{decision:'link',amount_minor:'100000',entry_id:opening,external_id:'opening-001'})]));
 assert.equal(d.snapshot.candidates.length,1);assert.equal(d.snapshot.candidates[0].kind,'opening');
 const receipt=await confirm(db,d);assert.equal(receipt.rows[0].entry_id,opening);assert.equal(await balance(db),'100000');
 assert.deepEqual(await summary(),before);assert.equal(before.income_minor,'0');
 assert.equal((await db.query('select count(*) from public.journal_entries')).rows[0].count,journal);
 assert.equal((await confirm(db,d,receipt.batch_id)).replayed,true);
 await rejected(db,async()=>confirm(db,await prepared(db,data(f,[row(1,{decision:'income',amount_minor:'100000',external_id:'opening-001',distinct:true})],{file_digest:'c'.repeat(64)}))),'IMPORT_IDENTITY_CONFLICT');
 const overlap=await confirm(db,await prepared(db,data(f,[row(1,{decision:'duplicate',amount_minor:'100000',entry_id:opening,external_id:'opening-001'})],{file_digest:'c'.repeat(64)})));
 await rejected(db,()=>undo(db,receipt.batch_id),'IMPORT_DEPENDENCY_CONFLICT');await undo(db,overlap.batch_id);
 const undone=await undo(db,receipt.batch_id);assert.deepEqual(undone.effects,[]);assert.deepEqual(undone.reversals,[]);
 assert.equal((await db.query('select count(*) from public.import_claims where active')).rows[0].count,'0');
 assert.equal((await confirm(db,d,receipt.batch_id)).undone,true);
 await rejected(db,async()=>confirm(db,await prepared(db,{...data(f,[row(1,{decision:'income',amount_minor:'100000',external_id:'opening-001',distinct:true})]),reimport_of:receipt.batch_id})),'IMPORT_IDENTITY_CONFLICT');
 await confirm(db,await prepared(db,{...data(f,[row(1,{decision:'link',amount_minor:'100000',entry_id:opening,external_id:'opening-001'})]),reimport_of:receipt.batch_id}));
 assert.deepEqual(await summary(),before);assert.equal(await balance(db),'100000');
});

scenario('P2 abertura: conta, espaço, data, valor, sinal e original corrigido não autorizam vínculo',async(db,f)=>{
 const opening=(await db.query("select id from public.journal_entries where space_id=$1 and kind='opening'",[f.space_id])).rows[0].id;
 const other=(await db.query('select public.create_personal_asset_account($1,$2,$3,$4) v',[randomUUID(),'Outra conta fictícia','0',day])).rows[0].v.account_id;
 for(const change of [{date:'2020-01-03'},{amount_minor:'99999'},{amount_minor:'-100000'}]){
  await rejected(db,async()=>confirm(db,await prepared(db,data(f,[row(1,{decision:'link',entry_id:opening,amount_minor:'100000',...change})]))),'RESOURCE_NOT_AVAILABLE');
 }
 const wrongAccount=data(f,[row(1,{decision:'link',entry_id:opening,amount_minor:'100000'})],{account_id:other});
 assert.deepEqual((await preview(db,wrongAccount)).candidates,[]);
 await rejected(db,async()=>confirm(db,await prepared(db,wrongAccount)),'RESOURCE_NOT_AVAILABLE');
 const foreign=await fixture(db);
 const foreignOpening=(await db.query("select id from public.journal_entries where space_id=$1 and kind='opening'",[foreign.space_id])).rows[0].id;
 await identity(db,f.actor);
 await rejected(db,async()=>confirm(db,await prepared(db,data(f,[row(1,{decision:'link',amount_minor:'100000',entry_id:foreignOpening})]))),'IMPORT_DEPENDENCY_CONFLICT');
 await rejected(db,()=>preview(db,data(f,[row()],{account_id:foreign.first_asset_account_id})),'RESOURCE_NOT_AVAILABLE');
 await db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),opening,'Neutralizar abertura fictícia']);
 const corrected=data(f,[row(1,{decision:'link',entry_id:opening,amount_minor:'100000'})]);
 assert.deepEqual((await preview(db,corrected)).candidates,[]);
 await rejected(db,async()=>confirm(db,await prepared(db,corrected)),'IMPORT_DEPENDENCY_CONFLICT');
 assert.equal(await balance(db),'0');
});

scenario('P2 datas próximas: ±0..3 exigem distinto; ±4 não, com data exata para vínculos',async(db)=>{
 for(const kind of ['income','expense'])for(const offset of [-4,-3,-2,-1,0,1,2,3,4]){
  const f=await fixture(db),date=`2020-01-${String(10+offset).padStart(2,'0')}`;
  const amount=kind==='income'?'5000':'-5000',manualBalance=kind==='income'?'105000':'95000',doubleBalance=kind==='income'?'110000':'90000';
  const manual=(await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8) v',[randomUUID(),kind,f.first_asset_account_id,null,'5000','2020-01-10','Pix manual fictício',null])).rows[0].v.entry_id;
  const d=await prepared(db,data(f,[row(1,{date,decision:kind,amount_minor:amount})],{source_digest:null}));
  assert.equal(d.snapshot.candidates.length,Math.abs(offset)<=3?1:0);
  if(Math.abs(offset)<=3){
   await rejected(db,()=>confirm(db,d),'IMPORT_REVIEW_CONFLICT');assert.equal(await balance(db),manualBalance);
  }
  if(offset!==0)for(const decision of ['link','duplicate'])await rejected(db,async()=>confirm(db,await prepared(db,data(f,[row(1,{date,decision,entry_id:manual,amount_minor:amount})]))),'RESOURCE_NOT_AVAILABLE');
  const receipt=await confirm(db,{...d,rows:d.rows.map(r=>({...r,distinct:Math.abs(offset)<=3}))});
  assert.notEqual(receipt.rows[0].entry_id,manual);assert.equal(await balance(db),doubleBalance);
  await undo(db,receipt.batch_id);assert.equal(await balance(db),manualBalance);
 }
});

scenario('P2 datas próximas: candidatos por linha, conta e sinal sem contaminação do lote',async(db,f)=>{
 const other=(await db.query('select public.create_personal_asset_account($1,$2,$3,$4) v',[randomUUID(),'Outro ativo fictício','0',day])).rows[0].v.account_id;
 for(const [kind,account,amount,date] of [['expense',f.first_asset_account_id,'5000','2020-01-10'],['income',f.first_asset_account_id,'6000','2020-01-10'],['expense',other,'7000','2020-01-10']]){
  await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),kind,account,null,amount,date,'Candidato fictício',null]);
 }
 const d=await prepared(db,data(f,[row(1,{date:'2020-01-11',distinct:true}),row(2,{date:'2020-02-10'}),row(3,{date:'2020-01-10',amount_minor:'-6000'}),row(4,{date:'2020-01-10',amount_minor:'-7000'})],{source_digest:null}));
 assert.equal(d.snapshot.candidates.length,1);
 const receipt=await confirm(db,d);assert.equal(receipt.rows.length,4);assert.equal(await balance(db),'71000');
});

scenario('P2 datas próximas: candidato corrigido após prévia exige revisão nova sob locks',async(db,f)=>{
 const manual=(await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8) v',[randomUUID(),'expense',f.first_asset_account_id,null,'5000','2020-01-10','Pix posterior fictício',null])).rows[0].v.entry_id;
 const d=await prepared(db,data(f,[row(1,{date:'2020-01-11',distinct:true})]));
 await db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),manual,'Correção fictícia após prévia']);
 await rejected(db,()=>confirm(db,d),'IMPORT_REVIEW_CONFLICT');assert.equal(await balance(db),'100000');
 await confirm(db,await prepared(db,d));assert.equal(await balance(db),'95000');
});

scenario('prévia pura, dois Pix legítimos, replay integral, desfazer e reimportar explícito',async(db,f)=>{
 const d=await prepared(db,data(f,[row(1),row(2)]));assert.equal(await balance(db,f),'100000');
 const id=randomUUID(),r=await confirm(db,d,id);assert.equal(r.rows.length,2);assert.equal(await balance(db,f),'90000');
 assert.deepEqual(await confirm(db,d,id),{...r,replayed:true});
 await rejected(db,()=>confirm(db,{...d,parser:'s3:1:ofx:102'},id),'IDEMPOTENCY_CONFLICT');
 await rejected(db,()=>confirm(db,d),'IMPORT_REVIEW_CONFLICT');
 await db.query('set constraints all immediate');await db.query('set constraints all deferred');
 await undo(db,id,randomUUID(),'Prévia fictícia',true);assert.equal(await balance(db,f),'90000');
 const uid=randomUUID(),u=await undo(db,id,uid);assert.equal(u.reversals.length,2);assert.equal(await balance(db,f),'100000');
 assert.deepEqual(await undo(db,id,uid),{...u,replayed:true});
 await rejected(db,()=>undo(db,id,uid,'Outro motivo'),'IDEMPOTENCY_CONFLICT');
 const before=await confirm(db,d,id);assert.equal(before.undone,true);assert.equal(before.replayed,true);
 const again=await prepared(db,{...data(f,[row(1),row(2)]),reimport_of:id});await confirm(db,again);assert.equal(await balance(db,f),'90000');
});
scenario('identidade forte, colisão, sobreposição e manual reconciliado não duplicam dinheiro',async(db,f)=>{
 const d=await prepared(db,data(f,[row(1,{external_id:'001'})]));const r=await confirm(db,d);
 const entry=r.rows[0].entry_id;
 const overlap=data(f,[row(1,{external_id:'001',decision:'duplicate',entry_id:entry})],{file_digest:'c'.repeat(64)});
 await confirm(db,await prepared(db,overlap));assert.equal(await balance(db,f),'95000');
 await rejected(db,async()=>confirm(db,await prepared(db,data(f,[row(1,{external_id:'001',amount_minor:'-4999'})],{file_digest:'d'.repeat(64)}))),'IMPORT_IDENTITY_CONFLICT');
 await rejected(db,()=>undo(db,r.batch_id),'IMPORT_DEPENDENCY_CONFLICT');
 const manual=(await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8) v',[randomUUID(),'income',f.first_asset_account_id,null,'2500',day,'Manual fictício',null])).rows[0].v;
 const before=(await db.query('select to_jsonb(e) v from public.journal_entries e where id=$1',[manual.entry_id])).rows[0].v;
 const linked=await confirm(db,await prepared(db,data(f,[row(1,{decision:'link',amount_minor:'2500',entry_id:manual.entry_id})],{file_digest:'e'.repeat(64)})));
 assert.equal(await balance(db,f),'97500');await undo(db,linked.batch_id);assert.equal(await balance(db,f),'97500');
 assert.deepEqual((await db.query('select to_jsonb(e) v from public.journal_entries e where id=$1',[manual.entry_id])).rows[0].v,before);
});
scenario('dependência posterior e última linha inválida recusam lote inteiro',async(db,f)=>{
 const invalid=await prepared(db,data(f,[row(1),row(2,{decision:'review'})]));
 await rejected(db,()=>confirm(db,invalid),'INVALID_INPUT');assert.equal(await balance(db,f),'100000');
 assert.equal((await db.query('select count(*) from public.import_batches')).rows[0].count,'0');
 const r=await confirm(db,await prepared(db,data(f)));
 await db.query('select public.correct_personal_movement($1,$2,$3,null)',[randomUUID(),r.rows[0].entry_id,'Correção posterior fictícia']);
 await rejected(db,()=>undo(db,r.batch_id),'IMPORT_DEPENDENCY_CONFLICT');assert.equal(await balance(db,f),'100000');
});

scenario('CSV sem identidade → duplicate OFX registra FITID e preserva observações e desfazer',async(db,f)=>{
 const csv=await confirm(db,await prepared(db,data(f,[row()],{source_digest:null})));
 const entry=csv.rows[0].entry_id;
 const ofx=(digest,extra={})=>data(f,[row(1,{decision:'duplicate',entry_id:entry,external_id:'000-FITID',...extra})],{parser:'s3:1:ofx:102',file_digest:digest.repeat(64)});
 // Even a privileged synthetic insertion cannot bypass the deferred claim guard.
 await rejected(db,async()=>{
  await db.query('reset role');const forged=randomUUID(),payload=ofx('2');
  await db.query('insert into public.import_batches(id,space_id,account_id,request_payload,file_digest,parser,source_digest,created_by) values($1,$2,$3,$4,$5,$6,$7,$8)',[forged,f.space_id,f.first_asset_account_id,payload,payload.file_digest,payload.parser,payload.source_digest,f.actor]);
  await db.query("insert into public.import_rows(space_id,batch_id,ordinal,decision,effective_on,amount_minor,description,external_id,entry_id,line_id) values($1,$2,1,'duplicate',$3,-5000,'Pix fictício','000-FITID',$4,$5)",[f.space_id,forged,day,entry,csv.rows[0].line_id]);
  await db.query('set constraints all immediate');
 },'IMPORT_INTEGRITY_ERROR');await identity(db,f.actor);
 const firstPayload=await prepared(db,ofx('c')), first=await confirm(db,firstPayload);
 const overlap=await prepared(db,ofx('d'));
 assert.equal(overlap.snapshot.identities.length,1);
 assert.equal(overlap.snapshot.identities[0].entry_id,entry);
 assert.equal(overlap.snapshot.identities[0].external_id,'000-FITID');
 assert.deepEqual(await confirm(db,firstPayload,first.batch_id),{...first,replayed:true});
 await rejected(db,async()=>confirm(db,await prepared(db,ofx('e',{decision:'expense',entry_id:null,distinct:true}))),'IMPORT_IDENTITY_CONFLICT');
 for(const change of [{amount_minor:'-4999'},{date:'2020-01-03'},{description:'Conteúdo divergente'}]){
  await rejected(db,async()=>confirm(db,await prepared(db,ofx('e',change))),'IMPORT_IDENTITY_CONFLICT');
 }
 await rejected(db,async()=>confirm(db,await prepared(db,ofx('e',{external_id:'OUTRO-FITID'}))),'IMPORT_IDENTITY_CONFLICT');
 const next=await confirm(db,overlap); // Repeated observation must not collide with the unique claims.
 assert.equal((await db.query('select count(*) from public.import_claims where active and external_id=$1',['000-FITID'])).rows[0].count,'1');
 assert.equal(await balance(db),'95000');
 await rejected(db,()=>undo(db,first.batch_id),'IMPORT_DEPENDENCY_CONFLICT');
 await rejected(db,()=>undo(db,csv.batch_id),'IMPORT_DEPENDENCY_CONFLICT');
 await undo(db,next.batch_id);
 const withoutId=await confirm(db,await prepared(db,ofx('3',{external_id:null})));
 assert.equal(await balance(db),'95000');await undo(db,withoutId.batch_id);
 assert.equal((await preview(db,ofx('e'))).identities.length,1);
 await undo(db,first.batch_id);
 assert.equal((await preview(db,ofx('e'))).identities.length,0);
 assert.equal((await db.query('select count(*) from public.import_claims where not active and external_id=$1',['000-FITID'])).rows[0].count,'1');
 assert.equal(await balance(db),'95000'); // Metadata-only undo never compensates the CSV posting.
 for(const attempted of [ofx('e',{decision:'expense',entry_id:null,distinct:true}),
  {...ofx('c',{decision:'expense',entry_id:null,distinct:true}),reimport_of:first.batch_id},
  ofx('e',{description:'Conteúdo histórico divergente'})]){
  await rejected(db,async()=>confirm(db,await prepared(db,attempted)),'IMPORT_IDENTITY_CONFLICT');
 }
 const reimport=await confirm(db,await prepared(db,{...ofx('c',{decision:'link'}),reimport_of:first.batch_id}));
 assert.equal((await preview(db,ofx('e'))).identities.length,1);
 await undo(db,reimport.batch_id);await undo(db,csv.batch_id);
 assert.equal(await balance(db),'100000');
 assert.equal((await confirm(db,firstPayload,first.batch_id)).undone,true);
 // Once the original financial fact is actually neutralized, a new generation
 // may post through explicit reimport, keeping both old identities historical.
 const recreated=await confirm(db,await prepared(db,{...ofx('c',{decision:'expense',entry_id:null}),reimport_of:first.batch_id}));
 assert.notEqual(recreated.rows[0].entry_id,entry);assert.equal(await balance(db),'95000');
 await undo(db,recreated.batch_id);assert.equal(await balance(db),'100000');
 // Weak overlap remains a conscious distinct movement, never a unique financial hash.
 const weak=await confirm(db,await prepared(db,data(f,[row(1),row(2)],{source_digest:null,file_digest:'f'.repeat(64)})));
 assert.notEqual(weak.rows[0].entry_id,weak.rows[1].entry_id);assert.equal(await balance(db),'90000');
 await confirm(db,await prepared(db,data(f,[row(1,{distinct:true})],{source_digest:null,file_digest:'1'.repeat(64)})));
 assert.equal(await balance(db),'85000');
});

scenario('servidor recusa campos de outra decisão antes da prévia e da confirmação',async(db,f)=>{
 for(const decision of ['review','income','expense','link','duplicate']){
  const bad=data(f,[row(1,{decision,amount_minor:decision==='income'?'5000':'-5000',entry_id:['link','duplicate'].includes(decision)?randomUUID():null,reason:'Motivo antigo'})]);
  await rejected(db,()=>preview(db,bad),'INVALID_INPUT');
  await rejected(db,()=>confirm(db,{...bad,snapshot:{}}),'INVALID_INPUT');
 }
 for(const change of [{entry_id:randomUUID()},{decision:'ignore',reason:'Revisão fictícia',category_id:randomUUID()},
  {decision:'duplicate',entry_id:randomUUID(),distinct:true},{decision:'ignore'},{decision:'exclude',reason:' '}]){
  const bad=data(f,[row(1,change)]);await rejected(db,()=>preview(db,bad),'INVALID_INPUT');
  await rejected(db,()=>confirm(db,{...bad,snapshot:{}}),'INVALID_INPUT');
 }
 assert.equal(await balance(db),'100000');
 assert.equal((await db.query('select count(*) from public.import_batches')).rows[0].count,'0');
});
scenario('snapshot obsoleto, ID forte repetido e dinheiro JSON numérico falham',async(db,f)=>{
 const d=await prepared(db,data(f));await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),'expense',f.first_asset_account_id,null,'5000',day,'Manual concorrente',null]);
 await rejected(db,()=>confirm(db,d),'IMPORT_REVIEW_CONFLICT');
 await rejected(db,async()=>confirm(db,await prepared(db,data(f,[row(1,{external_id:'id',distinct:true}),row(2,{external_id:'id',distinct:true})]))),'IMPORT_IDENTITY_CONFLICT');
 await rejected(db,()=>preview(db,data(f,[row(1,{amount_minor:-5000})])),'INVALID_INPUT');
});
scenario('RLS A/B/anon, IDs cruzados, escrita direta e helper privado recusados',async(db,a)=>{
 const r=await confirm(db,await prepared(db,data(a)));const b=await fixture(db);
 assert.equal((await db.query('select public.get_personal_import($1) v',[r.batch_id])).rows[0].v,null);
 await rejected(db,()=>preview(db,data(a)),'RESOURCE_NOT_AVAILABLE');
 for(const table of ['import_batches','import_rows','import_claims','import_undos','classification_rule_versions']){
  assert.equal((await db.query(`select count(*) from public.${table}`)).rows[0].count,'0');
  await rejected(db,()=>db.query(`delete from public.${table}`));
 }
 await rejected(db,()=>db.query('select private.import_result($1,$2,false)',[a.space_id,r.batch_id]));
 await identity(db,b.actor,'anon');await rejected(db,()=>preview(db,data(b)));await identity(db,a.actor);
});

scenario('limite de 500, totais além de Number.MAX_SAFE_INTEGER e desempenho do COMMIT',async(db,f)=>{
 const rows=Array.from({length:500},(_,i)=>row(i+1,{decision:'income',amount_minor:'900000000000000',description:'Lote sintético de limite'}));
 const start=performance.now();const d=await prepared(db,data(f,rows));const r=await confirm(db,d);
 await db.query('set constraints all immediate');
 assert.equal(r.rows.length,500);assert.equal(await balance(db),'450000000000100000');
 console.log('S3 limite 500: validação + postagem + constraints em ms',Math.round(performance.now()-start));
 await rejected(db,()=>preview(db,data(f,[...rows,row(501)])),'INVALID_INPUT');
});

test('S3: concorrência real, UUID igual e UUIDs distintos não duplicam confirmações',async()=>{
 const setup=await connect();let f,d;
 try{await setup.query('begin');f=await fixture(setup);d=await prepared(setup,data(f,[row(1,{external_id:'concurrent'})]));await setup.query('commit');}finally{await setup.end();}
 const a=await connect(),b=await connect();const id=randomUUID();
 async function write(db,request,payload){try{await db.query('begin');await identity(db,f.actor);const r=await confirm(db,payload,request);await db.query('commit');return r;}catch(e){await db.query('rollback');throw e;}}
 try{
  const identical=await Promise.all([write(a,id,d),write(b,id,d)]);assert.equal(identical[0].batch_id,identical[1].batch_id);assert.equal(identical.filter(x=>x.replayed).length,1);
  await a.query('begin');await identity(a,f.actor);const next=await prepared(a,data(f,[row(1,{external_id:'other',amount_minor:'-4999'})],{file_digest:'c'.repeat(64)}));await a.query('commit');
  const races=await Promise.allSettled([write(a,randomUUID(),next),write(b,randomUUID(),next)]);
  assert.equal(races.filter(r=>r.status==='fulfilled').length,1);assert.equal(races.filter(r=>r.status==='rejected').length,1);
  await a.query('begin');await identity(a,f.actor);assert.equal(await balance(a),'90001');await a.query('rollback');
  await b.query('begin');await identity(b,f.actor);const archivePayload=await prepared(b,data(f,[row(1,{amount_minor:'-4998'})],{file_digest:'d'.repeat(64)}));await b.query('commit');
  const pid=(await b.query('select pg_backend_pid() pid')).rows[0].pid;
  await a.query('begin');await a.query('update public.accounts set archived_at=now() where id=$1',[f.first_asset_account_id]);
  const blocked=write(b,randomUUID(),archivePayload);let waiting=false;
  for(let i=0;i<50;i++){waiting=(await a.query("select wait_event_type='Lock' waiting from pg_stat_activity where pid=$1",[pid])).rows[0]?.waiting;if(waiting)break;await new Promise(resolve=>setTimeout(resolve,20));}
  assert.equal(waiting,true,'Confirmação espera o lock real da conta');await a.query('commit');
  await assert.rejects(blocked,e=>e.detail==='RESOURCE_NOT_AVAILABLE');
 }finally{await a.query('rollback');await b.query('rollback');await a.end();await b.end();}
});

test('S3: falha diferida no COMMIT reverte lote, claims, diário e recibo',async()=>{
 const db=await connect();let f;
 try{
  await db.query('begin');f=await fixture(db);await db.query('commit');
  await db.query('begin');
  await db.query("create function private.s3_test_commit_fail() returns trigger language plpgsql set search_path='' as $$ begin raise exception 'Synthetic failure' using errcode='23514';end $$");
  await db.query('create constraint trigger zz_s3_test_fail after insert on public.import_batches deferrable initially deferred for each row execute function private.s3_test_commit_fail()');
  await identity(db,f.actor);const d=await prepared(db,data(f));const r=await confirm(db,d);assert.equal(r.rows.length,1);
  await assert.rejects(db.query('commit'),{code:'23514'});
  await db.query('begin');await identity(db,f.actor);assert.equal(await balance(db),'100000');assert.equal((await db.query('select count(*) from public.import_batches')).rows[0].count,'0');
 }finally{await db.query('rollback');await db.end();}
});

test('S3 P2: observações fortes concorrentes reutilizam claim após nova revisão',async()=>{
 const setup=await connect();let f,payloads;
 try{
  await setup.query('begin');f=await fixture(setup);
  const csv=await confirm(setup,await prepared(setup,data(f,[row()],{source_digest:null})));
  payloads=await Promise.all(['c','d'].map(digest=>prepared(setup,data(f,[row(1,{decision:'duplicate',entry_id:csv.rows[0].entry_id,external_id:'race-FITID'})],{parser:'s3:1:ofx:102',file_digest:digest.repeat(64)}))));
  await setup.query('commit');
 }finally{await setup.end();}
 const clients=await Promise.all([connect(),connect()]);
 const write=async(db,payload)=>{try{await db.query('begin');await identity(db,f.actor);const receipt=await confirm(db,payload);await db.query('commit');return receipt;}catch(e){await db.query('rollback');throw e;}};
 try{
  const outcomes=await Promise.allSettled(clients.map((db,i)=>write(db,payloads[i])));
  assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
  const loser=outcomes.findIndex(r=>r.status==='rejected');assert.equal(outcomes[loser].reason.detail,'IMPORT_REVIEW_CONFLICT');
  const db=clients[loser];await db.query('begin');await identity(db,f.actor);const fresh=await prepared(db,payloads[loser]);await db.query('commit');
  await write(db,fresh);await db.query('begin');await identity(db,f.actor);
  assert.equal((await db.query('select count(*) from public.import_claims where active and external_id=$1',['race-FITID'])).rows[0].count,'1');
  assert.equal(await balance(db),'95000');await db.query('rollback');
 }finally{for(const db of clients){await db.query('rollback');await db.end();}}
});

scenario('regras versionadas, conflitos, arquivamento e remoção preservam o dinheiro',async(db,f)=>{
 const cat=(await db.query('select public.create_personal_category($1,$2,$3) v',[randomUUID(),'expense','S3 categoria fictícia'])).rows[0].v.category_id;
 const id=randomUUID(),request=randomUUID();const d={revision:'0',direction:'expense',operator:'contains',pattern:'ACADEMIA',category_id:cat,priority:10,active:true,removed:false};
 const save=async(p=d,req=request)=>(await db.query('select public.personal_import_rules($1,$2,$3) v',[req,id,p])).rows[0].v;
 assert.equal((await save()).revision,'1');assert.equal((await save()).replayed,true);
 await rejected(db,()=>save({...d,pattern:'outro'}),'IDEMPOTENCY_CONFLICT');
 await rejected(db,()=>save(d,randomUUID()),'IMPORT_REVIEW_CONFLICT');
 await save({...d,revision:'1',active:false},randomUUID());
 await db.query('select public.archive_personal_category($1,$2)',[randomUUID(),cat]);
 assert.equal((await db.query('select public.personal_import_rules() v')).rows[0].v.items[0].active,false);
 await save({...d,revision:'2',removed:true,active:false},randomUUID());
 assert.deepEqual((await db.query('select public.personal_import_rules() v')).rows[0].v.items,[]);
 assert.equal(await balance(db,f),'100000');
});

scenario('transferência própria e pagamento S2 reconciliam sem nova receita ou consumo',async(db,f)=>{
 const destination=(await db.query('select public.create_personal_asset_account($1,$2,$3,$4) v',[randomUUID(),'Destino fictício S3','0',day])).rows[0].v.account_id;
 const transfer=(await db.query('select public.post_personal_movement($1,$2,$3,$4,$5,$6,$7,$8) v',[randomUUID(),'transfer',f.first_asset_account_id,destination,'3500',day,'Transferência fictícia',null])).rows[0].v.entry_id;
 const outgoing=await confirm(db,await prepared(db,data(f,[row(1,{decision:'link',entry_id:transfer,amount_minor:'-3500'})])));
 await confirm(db,await prepared(db,data(f,[row(1,{decision:'link',entry_id:transfer,amount_minor:'3500'})],{account_id:destination,file_digest:'c'.repeat(64)})));
 assert.equal(await balance(db),'100000');await undo(db,outgoing.batch_id);assert.equal(await balance(db),'100000');
 const card=(await db.query('select public.mutate_personal_card($1,null,$2,$3,$4) v',[randomUUID(),'0','create',{name:'Cartão S3 fictício',closing_day:10,due_day:17}])).rows[0].v.card_id;
 await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5)',[randomUUID(),card,'1','purchase',{amount_minor:'30000',effective_on:day,description:'Compra fictícia S3'}]);
 const cards=(await db.query('select public.get_personal_cards(p_as_of=>$1,p_from=>$1) v',[day])).rows[0].v;const invoice=cards.cards[0].agenda.invoices[0].id;
 const payment=(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) v',[randomUUID(),card,'2','payment',{amount_minor:'15000',effective_on:day,description:'Pagamento fictício S3',invoice_id:invoice,account_id:f.first_asset_account_id}])).rows[0].v;
 const entry=(await db.query('select entry_id from public.card_transactions where id=$1',[payment.transaction_id])).rows[0].entry_id;
 const before=(await db.query('select public.get_personal_cards(p_as_of=>$1,p_from=>$1) v',[day])).rows[0].v;
 assert.equal(before.cash_minor,'85000');assert.equal(before.card_consumption_minor,'30000');
 await confirm(db,await prepared(db,data(f,[row(1,{decision:'link',entry_id:entry,amount_minor:'-15000'})],{file_digest:'d'.repeat(64)})));
 const after=(await db.query('select public.get_personal_cards(p_as_of=>$1,p_from=>$1) v',[day])).rows[0].v;
 assert.equal(after.cash_minor,before.cash_minor);assert.equal(after.consumption_minor,before.consumption_minor);
 assert.equal(after.cards[0].agenda.net_liability_minor,before.cards[0].agenda.net_liability_minor);
});

scenario('reclassificação posterior bloqueia desfazer e replay antecede arquivamento',async(db,f)=>{
 const payload=await prepared(db,data(f));const id=randomUUID(),created=await confirm(db,payload,id);
 const category=(await db.query('select public.create_personal_category($1,$2,$3) v',[randomUUID(),'expense','Reclassificação fictícia S3'])).rows[0].v.category_id;
 await db.query('select public.classify_personal_movement($1,$2,$3,$4,$5)',[randomUUID(),created.rows[0].entry_id,category,'1','Revisão posterior fictícia']);
 await rejected(db,()=>undo(db,id),'IMPORT_DEPENDENCY_CONFLICT');
 await db.query('update public.accounts set archived_at=now() where id=$1',[f.first_asset_account_id]);
 assert.equal((await confirm(db,payload,id)).replayed,true);await rejected(db,()=>confirm(db,payload),'RESOURCE_NOT_AVAILABLE');
});

scenario('mais de 1000 candidatos recusa a prévia sem truncar correspondências',async(db,f)=>{
 await db.query("select public.post_financial_event($1,'expense',(select account_id from public.technical_accounts where space_id=$1 and purpose='general_expense'),$2,5000,$3,'Candidato sintético','s3:candidate-limit:'||n::text) from generate_series(1,1001) n",[f.space_id,f.first_asset_account_id,day]);
 await rejected(db,()=>preview(db,data(f)),'IMPORT_CANDIDATE_LIMIT');
 assert.equal((await db.query('select count(*) from public.import_batches')).rows[0].count,'0');
});

scenario('categoria aceita referencia regra/versão imutável e edição concorrente exige revisão',async(db,f)=>{
 const cat=(await db.query('select public.create_personal_category($1,$2,$3) v',[randomUUID(),'expense','Origem fictícia S3'])).rows[0].v.category_id;
 const rule=randomUUID(),rd={revision:'0',direction:'expense',operator:'contains',pattern:'Pix',category_id:cat,priority:1,active:true,removed:false};
 await db.query('select public.personal_import_rules($1,$2,$3)',[randomUUID(),rule,rd]);
 const payload=await prepared(db,data(f,[row(1,{category_id:cat,rule_id:rule,rule_revision:'1'})]));
 await db.query('select public.personal_import_rules($1,$2,$3)',[randomUUID(),rule,{...rd,revision:'1',priority:2}]);
 await rejected(db,()=>confirm(db,payload),'IMPORT_REVIEW_CONFLICT');
 const updated=await prepared(db,data(f,[row(1,{category_id:cat,rule_id:rule,rule_revision:'2'})]));const receipt=await confirm(db,updated);
 assert.equal(receipt.rows[0].rule_id,rule);assert.equal(receipt.rows[0].rule_revision,'2');
 await db.query('select public.personal_import_rules($1,$2,$3)',[randomUUID(),rule,{...rd,revision:'2',active:false,removed:true}]);
 const historic=(await db.query('select public.get_personal_import($1) v',[receipt.batch_id])).rows[0].v.rows[0];
 assert.equal(historic.rule_revision,'2');assert.equal(historic.rule.pattern,'Pix');
});
