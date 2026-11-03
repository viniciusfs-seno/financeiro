import {StrictMode} from 'react';
import {render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router-dom';
import {expect,it,vi} from 'vitest';
import {PreferencesProvider} from '../../components/preferences';
import {RecurrenceOperationHost} from '../recurrences/OperationHost';
import {ids,ctx,snapshot,stubRpc,item} from '../recurrences/test-fixtures';
import {record,type Params,type Rpc} from '../ledger/contracts';
import {canonical} from '../recurrences/contracts';
import {centralOriginReader,executeCentral,prepareCentral,readPayable,readPayablePage,readCentralReminder,type CentralIntent} from './client';
import {useCentralOperations} from './operations';
import {PayableForm,PreferenceForm} from './forms';
import {PayablePosition} from './Payables';
import {ReminderCard} from './Reminders';
const terms={name:'Conta única fictícia',payment:{medium:'bank',account_id:ids.account,card_id:null},category_id:null,forecast:{mode:'unknown',amount_minor:null}};
const intent:CentralIntent={action:'create',id:null,title:'Conta única',data:{terms,due_on:ctx.financial_day,due:{mode:'unknown',amount_minor:null},reason:'Decisão explícita'}};
function wire(){return{version:'1',space_id:ids.space,obligation:{id:ids.entry,space_id:ids.space,revision:'1',terms:{...terms,direction:'expense'},due_on:ctx.financial_day,due_minor:null,intent:'active',closure_event_id:null as string|null},attendance:{...item().attendance,closure_valid:false,evidence:[]},configuration:{pending:false,reason:null}};}
function stub(post?:(p:Params)=>Promise<unknown>):Rpc{return async(m,p)=>{
 if(m==='get_personal_central_context')return{version:'1',space_id:ids.space,space_revision:'0',preferences:[]};
 if(m==='preview_personal_central_command')return{version:'1',command:p.p_action,arguments:{obligation_id:p.p_obligation_id,data:{...record(p.p_data),terms:{...terms,direction:'expense'}}},expected:p.p_expected,context:ctx,dependencies:{},proposal:{fields:{terms:{...terms,direction:'expense'},due_on:ctx.financial_day}}};
 if(m==='mutate_personal_payable'&&post)return post(p);throw Error('RPC inesperada');
};}
function receipt(p:Params,replayed=false){const review=record(p.p_review);return{version:'1',space_id:ids.space,command:'create',request_id:p.p_request_id,event_id:ids.event,actor_id:ids.user,created_at:'2028-01-31T12:00:00Z',replayed,entity_revision:'1',space_revision:'1',obligation_id:ids.entry,target_table:'payable_obligations',target_key:{space_id:ids.space,id:ids.entry},proposal:review.proposal,context:ctx,allocation_ids:[],release_ids:[]};}
it('Central transport preserves original closed input types and exact bound payload; invalid receipt never confirms',async()=>{
 const rpc=vi.fn(stub(async p=>receipt(p))),p=await prepareCentral(rpc,ids.space,intent,new AbortController().signal);intent.data.reason='Decisão original alterada no formulário';
 const r=await executeCentral(rpc,ids.space,p,ids.event,new AbortController().signal);expect(r.obligation_id).toBe(ids.entry);const sent=rpc.mock.calls.find(([m])=>m==='mutate_personal_payable')![1];expect(record(record(sent.p_data).terms)).not.toHaveProperty('direction');expect(record(sent.p_data).reason).toBe('Decisão explícita');intent.data.reason='Decisão explícita';
 await expect(executeCentral(stub(async p=>({...receipt(p),space_id:ids.other})),ids.space,p,ids.event,new AbortController().signal)).rejects.toThrow();
 await expect(executeCentral(stub(async p=>({...receipt(p),target_key:{space_id:ids.space,id:ids.other}})),ids.space,p,ids.event,new AbortController().signal)).rejects.toThrow();
});
it('Central reads distinguish unknown D from zero and reject incomplete coverage',()=>{
 const p=readPayable(wire(),ids.space);expect(p.obligation.due_minor).toBeNull();expect(p.attendance.state).toBe('pending');expect(()=>readPayable({...wire(),obligation:{...wire().obligation,due_minor:'0'}},ids.space)).toThrow();
 expect(()=>readPayablePage({version:'1',space_id:ids.space,items:[wire()],space_revision:'1',context:ctx,range:{from:ctx.financial_day,to:ctx.financial_day,end_inclusive:true},next_cursor:null,coverage:{interval_evaluation:'incomplete',page:{complete:true,has_more:false,returned_count:1},overdue_outside:{exists:false}}},ids.space)).toThrow();
});
it.each(['allocate','release','close_refund'] as const)('Central preview accepts the exact %s identity sets in either user selection order, never a different set',async action=>{
 const low='10000000-0000-4000-8000-000000000001',high='f0000000-0000-4000-8000-000000000002';
 const data:Params=action==='allocate'?{allocations:[high,low].map(transaction_id=>({origin:{kind:'card_purchase',transaction_id},amount_minor:'100',expected_origin_revision:'0',replaces_allocation_id:null})),accept_excess:false,reason:'Seleção explícita'}
  :action==='release'?{allocation_ids:[high,low],reason:'Seleção explícita'}
  :{proofs:[high,low].map(allocation_id=>({allocation_id,refund_transaction_ids:[high,low]})),obligation_closed_confirmed:true,reason:'Seleção explícita'};
 const original=structuredClone(data),normalized=structuredClone(data);
 if(action==='allocate')normalized.allocations=[...(normalized.allocations as Params[])].reverse();
 else if(action==='release')normalized.allocation_ids=[low,high];
 else normalized.proofs=[low,high].map(allocation_id=>({allocation_id,refund_transaction_ids:[low,high]}));
 function transport(alter=false):Rpc{return async(method,p)=>{
  if(method==='get_personal_central_context')return{version:'1',space_id:ids.space,space_revision:'0',preferences:[]};
  if(method==='get_personal_payable')return wire();
  if(method==='preview_personal_central_command'){const returned=structuredClone(normalized);if(alter){if(action==='allocate')record((returned.allocations as Params[])[0].origin).transaction_id=ids.other;else if(action==='release')(returned.allocation_ids as string[])[0]=ids.other;else (returned.proofs as Params[])[0].refund_transaction_ids=[ids.other,high];}
   return{version:'1',command:action,arguments:{obligation_id:ids.entry,data:returned},expected:p.p_expected,context:ctx,dependencies:{},proposal:{}};}
  throw Error('RPC inesperada');
 };}
 const prepared=await prepareCentral(transport(),ids.space,{action,id:ids.entry,data,title:'Seleção'},new AbortController().signal);
 expect(prepared.intent.data).toEqual(original);expect(prepared.review.arguments).toEqual({obligation_id:ids.entry,data:normalized});expect(data).toEqual(original);
 await expect(prepareCentral(transport(true),ids.space,{action,id:ids.entry,data,title:'Seleção'},new AbortController().signal)).rejects.toThrow();
});
it('Central exact metadata fails closed on missing, duplicate or foreign IDs',async()=>{
 const make=(items:Params[]):Rpc=>async()=>({version:'1',space_id:ids.space,kind:'bank',complete:true,items});
 for(const rows of [[],[{canonical_id:ids.other,revision:'0',current_allocation_id:null}],[{canonical_id:ids.line,revision:'0',current_allocation_id:null},{canonical_id:ids.line,revision:'0',current_allocation_id:null}]])await expect(centralOriginReader(make(rows),ids.space)('bank',[ids.line],new AbortController().signal)).rejects.toThrow();
 expect(await centralOriginReader(make([{canonical_id:ids.line,revision:'0',current_allocation_id:ids.allocation}]),ids.space)('bank',[ids.line],new AbortController().signal)).toEqual([{canonical_id:ids.line,revision:'0',current_allocation_id:ids.allocation}]);
});
it('Central create distinguishes V0 and Dunknown; D confirmation is explicit and no fake recurrence identity',async()=>{
 const user=userEvent.setup(),submit=vi.fn();render(<PreferencesProvider><PayableForm action="create" rpc={stubRpc()} snapshot={snapshot} submit={submit}/></PreferencesProvider>);
 await user.type(screen.getByLabelText('Descrição da conta'),'Avulsa fictícia');await user.selectOptions(screen.getByLabelText('Qualificação de V'),'fixed');await user.type(screen.getByLabelText('Valor previsto V (R$)'),'0,00');await user.type(screen.getByLabelText('Motivo da decisão'),'Registro explícito');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));
 const data=submit.mock.calls[0][0].data;expect(data.terms.forecast).toEqual({mode:'fixed',amount_minor:'0'});expect(data.due).toEqual({mode:'unknown',amount_minor:null});expect(canonical(data)).not.toContain('series_id');expect(data.terms).not.toHaveProperty('nature');
 await user.click(screen.getByRole('checkbox',{name:/Manter devido desconhecido/}));await user.type(screen.getByLabelText('Valor devido D confirmado (R$)'),'100,00');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit).toHaveBeenCalledTimes(1);expect(screen.getByRole('alert')).toHaveTextContent('explicitamente');
});
it('Central position displays invalidated closure from server without presenting historical closure as current',()=>{
 const w=wire();w.obligation.closure_event_id=ids.event;w.attendance.state='needs_review';w.attendance.needs_review=true;w.attendance.reasons=['CLOSURE_PROOF_INVALID'];render(<PreferencesProvider><PayablePosition payable={readPayable(w,ids.space)}/></PreferencesProvider>);expect(screen.getByText('Necessita revisão',{exact:true})).toBeInTheDocument();expect(screen.queryByText('Encerrada por estorno integral',{exact:true})).not.toBeInTheDocument();
});
it('Central reminder validates booleans, typed target and exact material token; seen is never payment',()=>{
 const raw={version:'1',space_id:ids.space,context:ctx,source:{target:{kind:'payable',id:ids.entry},due_on:ctx.financial_day,situation_token:'a'.repeat(32),material:{},terminal:false,needs_review:false},preference:{source_kind:'payable',enabled:true,lead_days:3,overdue:true,revision:'0'},decision:null,evaluation:{eligible:true,visible:true,reason:'upcoming',seen:false,snoozed:false,stale_decision:false}};
 expect(readCentralReminder(raw,ids.space).evaluation.visible).toBe(true);expect(()=>readCentralReminder({...raw,evaluation:{...raw.evaluation,seen:true}},ids.space)).toThrow();expect(()=>readCentralReminder({...raw,source:{...raw.source,situation_token:'wrong'}},ids.space)).toThrow();
});
it('Central paused reminder uses the server suppression and explains the pause without claiming payment or closure',async()=>{
 const target={kind:'recurrence',key:{series_id:ids.series,segment_id:ids.segment,ordinal:'0'}};
 const rpc:Rpc=async()=>({version:'1',space_id:ids.space,context:ctx,source:{target,due_on:ctx.financial_day,situation_token:'a'.repeat(32),material:{intent:'paused'},terminal:false,needs_review:false},preference:{source_kind:'recurrence',enabled:true,lead_days:3,overdue:true,revision:'0'},decision:null,evaluation:{eligible:false,visible:false,reason:null,seen:false,snoozed:false,stale_decision:false}});
 render(<MemoryRouter><PreferencesProvider><RecurrenceOperationHost rpc={rpc} space={ids.space} signOut={vi.fn()}><ReminderCard rpc={rpc} space={ids.space} target={target}/></RecurrenceOperationHost></PreferencesProvider></MemoryRouter>);
 expect(await screen.findByText('Ocorrência pausada; sem alerta de cobrança nesta situação.')).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Ver ou adiar lembrete'})).not.toBeInTheDocument();
});
it('Central preferences load actual server values; changing source restores that source configuration rather than unsaved fields',async()=>{
 const rpc:Rpc=async()=>({version:'1',space_id:ids.space,preferences:[{source_kind:'payable',revision:'2',enabled:false,overdue:false,lead_days:7}]}),user=userEvent.setup();render(<PreferenceForm rpc={rpc} space={ids.space} submit={vi.fn()}/>);await waitFor(()=>expect(screen.getByLabelText('Tipo de compromisso')).toBeEnabled());expect(screen.getByRole('checkbox',{name:'Alertas internos ativos'})).not.toBeChecked();expect(screen.getByLabelText('Antecedência em dias civis')).toHaveValue('7');await user.selectOptions(screen.getByLabelText('Tipo de compromisso'),'invoice');expect(screen.getByRole('checkbox',{name:'Alertas internos ativos'})).toBeChecked();expect(screen.getByLabelText('Antecedência em dias civis')).toHaveValue('3');await user.selectOptions(screen.getByLabelText('Tipo de compromisso'),'payable');expect(screen.getByLabelText('Antecedência em dias civis')).toHaveValue('7');expect(screen.getByRole('checkbox',{name:'Alertas de atraso ativos'})).not.toBeChecked();
});
function Launch(){const ops=useCentralOperations(storedRpc,ids.space);return <button onClick={e=>ops.open({returnFocus:e.currentTarget,title:'Conta única',form:submit=><button onClick={()=>submit(intent)}>Consultar prévia</button>})}>Abrir conta</button>;}
let storedRpc:Rpc;
it('Central uncertain result survives another refusal and retains identical UUID/payload for replay in shared session host',async()=>{
 let n=0;const rpc=vi.fn(stub(async p=>{if(++n===1)throw TypeError('resposta perdida');if(n===2)throw{code:'42501',message:'CENTRAL_RESOURCE_NOT_AVAILABLE'};return receipt(p,true);}));storedRpc=rpc;
 render(<StrictMode><MemoryRouter><PreferencesProvider><RecurrenceOperationHost rpc={rpc} space={ids.space} signOut={vi.fn()}><Launch/></RecurrenceOperationHost></PreferencesProvider></MemoryRouter></StrictMode>);const user=userEvent.setup();await user.click(screen.getByRole('button',{name:'Abrir conta'}));await user.click(screen.getByRole('button',{name:'Consultar prévia'}));await user.click(await screen.findByRole('button',{name:'Confirmar decisão'}));await user.click(await screen.findByRole('button',{name:'Recuperar pedido original'}));await screen.findByRole('button',{name:'Recuperar pedido original'});expect(screen.queryByRole('button',{name:'Voltar aos campos'})).not.toBeInTheDocument();await user.click(screen.getByRole('button',{name:'Recuperar pedido original'}));await screen.findByText('Pedido recuperado por replay.');const calls=rpc.mock.calls.filter(([m])=>m==='mutate_personal_payable');expect(calls).toHaveLength(3);expect(calls[0][1]).toEqual(calls[1][1]);expect(calls[1][1]).toEqual(calls[2][1]);await waitFor(()=>expect(screen.getByRole('button',{name:'Conferir contas'})).toBeEnabled());
});
