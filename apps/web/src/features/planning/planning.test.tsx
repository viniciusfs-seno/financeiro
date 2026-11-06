import {StrictMode} from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router-dom';
import {it,expect,vi} from 'vitest';
import {PreferencesProvider} from '../../components/preferences';
import {RecurrenceOperationHost} from '../recurrences/OperationHost';
import {ids,ctx,snapshot} from '../recurrences/test-fixtures';
import {record,type Params,type Rpc} from '../ledger/contracts';
import {Planning} from './Planning';
import {GoalForm,PolicyForm,PurchaseForm,ReserveForm,planningFlowLabel} from './forms';
import {readPlanningContext,readProjection,readResource,readPlanningReceipt,readGoalSuggestion,planningFailure,preparePlanning,type PlanningIntent} from './client';
import {usePlanningOperations} from './operations';
const contextWire=()=>({version:'1',space_id:ids.space,context:ctx,space_revision:'0',policy:{accounts:[ids.account],margin_minor:'10000',horizon_days:90},accounts:[{id:ids.account,name:'Conta fictícia',archived:false}],cards:[]});
const curve=()=>({complete:true,reasons:[],budget_minor:'90000',minimum_minor:'90000',points:[{on:ctx.financial_day,phase:'base',cash_minor:'100000',reserve_minor:'0',available_minor:'90000'}]});
const projectionWire=()=>({version:'1',space_id:ids.space,no_financial_writes:true,planning_revision:'0',base_on:ctx.financial_day,horizon_on:'2028-04-30',base_minor:'100000',conservative:curve(),estimated:curve(),flows:[]});
const goalBody=()=>({name:'Meta fictícia',target_minor:'100000',deadline:null,weight:1,minimum_minor:'0',maximum_minor:null,paused:false,project_id:null,purchase_id:null});
const resource=()=>({space_id:ids.space,id:ids.entry,kind:'goal',revision:'1',body:goalBody()});
const intent:PlanningIntent={action:'save_goal',kind:'goal',id:null,body:goalBody(),reason:'Decisão explícita'};
function rpcStub(post?:(p:Params)=>Promise<unknown>):Rpc{return async(method,p)=>{
 if(method==='get_personal_planning_context')return contextWire();if(method==='get_personal_financial_projection')return projectionWire();
 if(method==='get_personal_planning_resources')return{version:'1',space_id:ids.space,items:[],next_cursor:null,coverage:{page_complete:true,has_more:false}};
 if(method==='get_personal_planning_resource')return{version:'1',space_id:ids.space,resource:resource(),derived:{reserved_minor:'0',auxiliary_proven_minor:'0'},context:ctx};
 if(method==='preview_personal_planning_command')return{version:'1',action:p.p_action,kind:p.p_kind,body:p.p_body,expected:p.p_expected,context:ctx};
 if(method==='mutate_personal_planning'&&post)return post(p);throw Error('Unexpected test RPC');
};}
function receipt(p:Params,replayed=false){return{version:'1',space_id:ids.space,request_id:p.p_request_id,action:p.p_action,kind:p.p_kind,body:record(p.p_review).body,resource_id:p.p_resource_id??ids.entry,event_id:ids.event,actor_id:ids.user,space_revision:'1',resource_revision:'1',no_financial_writes:true,replayed,at:'2028-01-31T12:00:00Z'};}
function wrap(children:React.ReactNode,rpc:Rpc=rpcStub()){return <StrictMode><MemoryRouter><PreferencesProvider><RecurrenceOperationHost rpc={rpc} space={ids.space} signOut={vi.fn()}>{children}</RecurrenceOperationHost></PreferencesProvider></MemoryRouter></StrictMode>;}
it('M3 transport rejects wrong space, numeric money and false complete budgets',()=>{
 expect(readProjection(projectionWire(),ids.space).conservative.budget_minor).toBe('90000');
 expect(()=>readProjection({...projectionWire(),space_id:ids.other},ids.space)).toThrow();
 expect(()=>readProjection({...projectionWire(),base_minor:100000},ids.space)).toThrow();
 expect(()=>readProjection({...projectionWire(),conservative:{...curve(),complete:false}},ids.space)).toThrow();
 expect(()=>readResource({...resource(),body:{...goalBody(),target_minor:1}},ids.space)).toThrow();
});
it('M3 preview binds a snapshot of original intent, not subsequent form edits',async()=>{
 const input=structuredClone(intent),rpc=vi.fn(rpcStub()),prepared=await preparePlanning(rpc,ids.space,input,new AbortController().signal);
 input.body.name='Edited after preview';expect(prepared.intent.body.name).toBe('Meta fictícia');expect(record(rpc.mock.calls.find(([m])=>m==='preview_personal_planning_command')![1].p_body).target_minor).toBe('100000');
});
it('M3 incompatible confirmed receipt remains untrusted rather than falsely successful',async()=>{
 const prepared=await preparePlanning(rpcStub(),ids.space,intent,new AbortController().signal),p={p_request_id:ids.allocation,p_action:intent.action,p_kind:intent.kind,p_review:prepared.review};
 const good=receipt(p);expect(readPlanningReceipt(good,ids.space,prepared,ids.allocation).body).toEqual(goalBody());
 for(const change of [{actor_id:null},{body:{...goalBody(),target_minor:'1'}},{space_revision:'0'},{event_id:null},{action:'reserve'}])expect(()=>readPlanningReceipt({...good,...change},ids.space,prepared,ids.allocation)).toThrow();
});
it('M3 suggestion parser rejects unbalanced residual, missing names and duplicate goal allocations',()=>{
 const s={version:'1',space_id:ids.space,scenario:'conservative',budget_minor:'10001',residual_minor:'1',allocations:[{goal_id:ids.entry,amount_minor:'10000'}],goal_names:{[ids.entry]:'Meta'},projection:{},conditional:false,requires_conservative_revalidation:true};
 expect(readGoalSuggestion(s,ids.space,'conservative').budget_minor).toBe('10001');for(const change of [{residual_minor:'2'},{goal_names:{}},{allocations:[...s.allocations,...s.allocations]},{budget_minor:10001}])expect(()=>readGoalSuggestion({...s,...change},ids.space,'conservative')).toThrow();
});
it('M3 capacity refusal explains preservation of existing records and never claims unknown success',()=>{
 const failure=planningFailure({code:'54000',message:'M3_RESOURCE_CAPACITY_EXCEEDED'});expect(failure.kind).toBe('rejected');expect(failure.message).toContain('1.000 registros');expect(failure.message).toContain('Nenhum novo registro foi confirmado');expect(failure.message).toContain('consultados e revisados');
});
it('M3 distinct obligations with the same date/value remain identifiable in reserve destination choices',()=>{
 const f={due_on:ctx.financial_day,amount_minor:'10000',source:{kind:'payable',terms:{name:'Conta identificada'}}};
 const one=planningFlowLabel({...f,identity:'payable:'+ids.entry}),two=planningFlowLabel({...f,identity:'payable:'+ids.line});expect(one).not.toBe(two);expect(one).toContain('Conta avulsa · Conta identificada');expect(one).toContain('R$ 100,00');expect(one).toContain(ids.entry);expect(planningFlowLabel({...f,amount_minor:null,identity:'payable:'+ids.entry})).toContain('valor desconhecido');
});
it('M3 projection distinguishes real cash, conservative budget and conditional exploration',async()=>{
 const rpc=rpcStub();render(wrap(<Planning rpc={rpc} snapshot={snapshot}/>,rpc));
 await screen.findByRole('heading',{name:'Caixa ao longo do período'});expect(screen.getByText('Conservador — sem renda ainda não recebida')).toBeInTheDocument();
 await userEvent.click(screen.getByLabelText('Explorar cenário estimado com receitas futuras qualificadas'));expect(screen.getByText('Estimado — condicionado às premissas')).toBeInTheDocument();expect(screen.getByText(/liberação hipotética não altera a reserva persistida/)).toBeInTheDocument();
});
it('M3 incomplete amounts are not rendered as zero or capacity to reserve',async()=>{
 const rpc:Rpc=async(m,p,s)=>m==='get_personal_financial_projection'?{...projectionWire(),conservative:{...curve(),complete:false,reasons:['UNKNOWN_AMOUNT'],budget_minor:null}}:rpcStub()(m,p,s);
 render(wrap(<Planning rpc={rpc} snapshot={snapshot}/>,rpc));await screen.findByText('A avaliação está incompleta');expect(screen.getByText('Há valor desconhecido; ele não foi considerado zero.')).toBeInTheDocument();expect(screen.getByText(/Orçamento de sugestão: Indeterminado/)).toBeInTheDocument();
});
it('M3 goal form validates integer weights and preserves exact BRL centavos',async()=>{
 const user=userEvent.setup(),submit=vi.fn();render(wrap(<GoalForm rpc={rpcStub()} space={ids.space} submit={submit}/>));
 await user.type(screen.getByLabelText('Nome da meta'),'Viagem');await user.type(screen.getByLabelText('Alvo da meta'),'100,01');await user.clear(screen.getByLabelText('Peso relativo'));await user.type(screen.getByLabelText('Peso relativo'),'1.5');await user.type(screen.getByLabelText('Motivo da decisão'),'Planejamento explícito');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit).not.toHaveBeenCalled();expect(screen.getByRole('alert')).toHaveTextContent('peso inteiro');
 await user.clear(screen.getByLabelText('Peso relativo'));await user.type(screen.getByLabelText('Peso relativo'),'3');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit.mock.calls[0][0].body.target_minor).toBe('10001');expect(submit.mock.calls[0][0].body.weight).toBe(3);
});
it('M3 margin is an explicit choice rather than an implicit zero',async()=>{
 const user=userEvent.setup(),submit=vi.fn(),context=readPlanningContext({...contextWire(),policy:null},ids.space);render(wrap(<PolicyForm context={context} submit={submit}/>));await user.click(screen.getByLabelText('Conta fictícia'));await user.type(screen.getByLabelText('Motivo da decisão'),'Configuração explícita');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit).not.toHaveBeenCalled();await user.type(screen.getByLabelText('Margem mínima escolhida'),'0,00');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit.mock.calls[0][0].body.margin_minor).toBe('0');
});
it('M3 reserve needs no transfer and sends a virtual metadata intention only',async()=>{
 const user=userEvent.setup(),submit=vi.fn(),goal=readResource(resource(),ids.space);render(wrap(<ReserveForm rpc={rpcStub()} snapshot={snapshot} goal={goal} projection={readProjection(projectionWire(),ids.space)} submit={submit}/>));await user.type(screen.getByLabelText('Quanto adicionar à reserva'),'200,00');await user.selectOptions(screen.getByLabelText('Conta-fonte da reserva'),ids.account);await user.type(screen.getByLabelText('Motivo da decisão'),'Destinação virtual explícita');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit.mock.calls[0][0].body).toMatchObject({goal_id:ids.entry,account_id:ids.account,amount_minor:'20000',coverage:[],consumptions:[]});expect(screen.queryByText('Referência financeira candidata')).not.toBeInTheDocument();
});
it('M3 hypothetical installment form preserves monthly anchor and requires cost assumptions',async()=>{
 const user=userEvent.setup(),submit=vi.fn();render(wrap(<PurchaseForm rpc={rpcStub()} snapshot={snapshot} context={readPlanningContext(contextWire(),ids.space)} submit={submit}/>));await user.type(screen.getByLabelText('Nome da intenção ou item'),'Compra planejada');await user.type(screen.getByLabelText('Custo total, incluindo juros e custos'),'100,00');await user.clear(screen.getByLabelText('Número de parcelas mensais'));await user.type(screen.getByLabelText('Número de parcelas mensais'),'3');await user.type(screen.getByLabelText('Motivo da decisão'),'Hipótese explícita');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit).not.toHaveBeenCalled();await user.click(screen.getByLabelText('Confirmei o custo total e as premissas; não há taxa omitida conhecida'));await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit.mock.calls[0][0].body.due_dates).toEqual(['2028-01-31','2028-02-29','2028-03-31']);expect(submit.mock.calls[0][0].body.active).toBe(false);
});
function Launch({rpc}:{rpc:Rpc}){const ops=usePlanningOperations(rpc,ids.space);return <button onClick={e=>ops.open({title:'Meta de teste',returnFocus:e.currentTarget,form:submit=><button onClick={()=>submit(intent)}>Consultar prévia</button>})}>Abrir decisão M3</button>;}
function PreviewIntent({rpc,value}:{rpc:Rpc;value:PlanningIntent}){const ops=usePlanningOperations(rpc,ids.space);return <button onClick={()=>ops.open({title:'Decisão auditada',form:submit=><button onClick={()=>submit(value)}>Consultar prévia auditada</button>})}>Abrir prévia auditada</button>;}
it('M3 confirmation exposes the exact reserve destination and newly consumed financial reference',async()=>{
 const value:PlanningIntent={action:'consume',kind:'reserve',id:ids.allocation,reason:'Consumo explícito',body:{goal_id:ids.entry,account_id:ids.account,amount_minor:'10000',coverage:[{identity:'payable:'+ids.line,amount_minor:'8000'}],consumptions:[{origin:{kind:'bank',entry_id:ids.event},amount_minor:'4000'}]}};
 const rpc:Rpc=async(m,p,s)=>{if(m==='get_personal_planning_resource')return{version:'1',space_id:ids.space,resource:{space_id:ids.space,id:ids.allocation,kind:'reserve',revision:'1',body:{...value.body,amount_minor:'14000',consumptions:[]}}};if(m==='preview_personal_planning_command')return{...record(await rpcStub()(m,p,s)),before:{...value.body,amount_minor:'14000',consumptions:[]}};return rpcStub()(m,p,s);};
 const user=userEvent.setup();render(wrap(<PreviewIntent rpc={rpc} value={value}/>,rpc));await user.click(screen.getByRole('button',{name:'Abrir prévia auditada'}));await user.click(screen.getByRole('button',{name:'Consultar prévia auditada'}));await screen.findByRole('heading',{name:'Confira a prévia.'});expect(screen.getByText('Destinações após a decisão')).toBeInTheDocument();expect(screen.getByText('payable:'+ids.line)).toBeInTheDocument();expect(screen.getByText('Nova prova de consumo')).toBeInTheDocument();expect(screen.getByText(ids.event)).toBeInTheDocument();expect(screen.getByText('Reservado antes da decisão')).toBeInTheDocument();
});
it('M3 confirmation exposes paused suggestions before confirming a goal revision',async()=>{
 const value={...intent,body:{...goalBody(),paused:true}},rpc=rpcStub(),user=userEvent.setup();render(wrap(<PreviewIntent rpc={rpc} value={value}/>,rpc));await user.click(screen.getByRole('button',{name:'Abrir prévia auditada'}));await user.click(screen.getByRole('button',{name:'Consultar prévia auditada'}));await screen.findByRole('heading',{name:'Confira a prévia.'});expect(screen.getByText('Sugestões da meta: pausadas.')).toBeInTheDocument();
});
it('M3 an old projection response cannot overwrite changed filters even when cancellation is ignored',async()=>{
 let calls=0,release!:(v:unknown)=>void;const user=userEvent.setup();
 const rpc:Rpc=async(m,p,s)=>{if(m==='get_personal_financial_projection'&&record(p.p_query).base_on){if(++calls===1)return new Promise(resolve=>{release=resolve;});return{...projectionWire(),horizon_on:record(p.p_query).horizon_on};}return rpcStub()(m,p,s);};
 render(wrap(<Planning rpc={rpc} snapshot={snapshot}/>,rpc));await screen.findByRole('heading',{name:'Caixa ao longo do período'});
 await user.click(screen.getByRole('button',{name:'Consultar corte e horizonte'}));fireEvent.change(screen.getByLabelText('Fim do horizonte'),{target:{value:'2028-05-01'}});await user.click(screen.getByRole('button',{name:'Consultar corte e horizonte'}));await screen.findByRole('heading',{name:'Caixa ao longo do período'});
 await act(async()=>{release({...projectionWire(),conservative:{...curve(),complete:false,reasons:['UNKNOWN_AMOUNT'],budget_minor:null}});});
 expect(calls).toBe(2);expect(screen.queryByText('A avaliação está incompleta')).not.toBeInTheDocument();expect(screen.getByText('Conservador — sem renda ainda não recebida')).toBeInTheDocument();
});
it('M3 uncovered source-account reserves are explained without presenting the remaining pool as executable',async()=>{
 const rpc:Rpc=async(m,p,s)=>m==='get_personal_financial_projection'?{...projectionWire(),conservative:{...curve(),complete:false,reasons:['RESERVE_COVERAGE_REQUIRES_REVIEW'],budget_minor:null}}:rpcStub()(m,p,s);
 render(wrap(<Planning rpc={rpc} snapshot={snapshot}/>,rpc));await screen.findByText('Uma reserva perdeu cobertura na conta-fonte; dinheiro em outra conta não a reconcilia automaticamente.');expect(screen.getByText(/Orçamento de sugestão: Indeterminado/)).toBeInTheDocument();
});
it('M3 uncertain replay preserves UUID/payload through another rejection and confirms only compatible receipt',async()=>{
 let n=0;const rpc=vi.fn(rpcStub(async p=>{if(++n===1)throw TypeError('response lost');if(n===2)throw{code:'42501',message:'M3_RESOURCE_NOT_AVAILABLE'};return receipt(p,true);})),user=userEvent.setup();render(wrap(<Launch rpc={rpc}/>,rpc));await user.click(screen.getByRole('button',{name:'Abrir decisão M3'}));await user.click(screen.getByRole('button',{name:'Consultar prévia'}));await user.click(await screen.findByRole('button',{name:'Confirmar decisão'}));await user.click(await screen.findByRole('button',{name:'Recuperar pedido original'}));expect(screen.queryByRole('button',{name:'Voltar aos campos'})).not.toBeInTheDocument();await user.click(await screen.findByRole('button',{name:'Recuperar pedido original'}));await screen.findByText('Pedido recuperado por replay.');const calls=rpc.mock.calls.filter(([m])=>m==='mutate_personal_planning');expect(calls).toHaveLength(3);expect(calls[0][1]).toEqual(calls[1][1]);expect(calls[1][1]).toEqual(calls[2][1]);await waitFor(()=>expect(screen.getByRole('button',{name:'Conferir planejamento'})).toBeEnabled());
});
