import {StrictMode,useState} from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter,Link,Routes,Route} from 'react-router-dom';
import {expect,it,vi} from 'vitest';
import {PreferencesProvider} from '../../components/preferences';
import {RecurrenceOperationHost,useRecurrenceOperations} from './OperationHost';
import {ids,terms,schedule,stubRpc,receiptFor,key,snapshot,occurrenceWire} from './test-fixtures';
import {OccurrenceDetail} from './Recurrences';
import {OccurrenceForm} from './forms';
import {readOccurrence} from './contracts';
import type {Params,Rpc} from '../ledger/contracts';
const intent={command:'C01' as const,title:'Criar fictícia',args:{p_terms:terms,p_schedule:schedule}};
function Launch(){const ops=useRecurrenceOperations();return <><button onClick={e=>ops.open({returnFocus:e.currentTarget,title:'Nova recorrência fictícia',form:submit=><button onClick={()=>submit(intent)}>Consultar prévia</button>})}>Abrir operação fictícia</button><Link to="/outra">Ir para outra tela</Link><Routes><Route path="*" element={<p>Tela em memória</p>}/></Routes></>;}
function RescheduleLaunch({rpc}:{rpc:Rpc}){const ops=useRecurrenceOperations();return <button onClick={e=>ops.open({returnFocus:e.currentTarget,title:'Reagendar',form:submit=><OccurrenceForm command="C05" rpc={rpc} snapshot={snapshot} occurrence={readOccurrence(occurrenceWire(),key)} submit={submit}/>})}>Abrir C05 fictício</button>;}
function setup(rpc:Rpc){render(<StrictMode><MemoryRouter><PreferencesProvider><RecurrenceOperationHost rpc={rpc} space={ids.space} signOut={vi.fn()}><Launch/></RecurrenceOperationHost></PreferencesProvider></MemoryRouter></StrictMode>);return userEvent.setup();}
async function review(user:ReturnType<typeof userEvent.setup>){await user.click(screen.getByRole('button',{name:'Abrir operação fictícia'}));await user.click(screen.getByRole('button',{name:'Consultar prévia'}));await screen.findByRole('heading',{name:'Confira a prévia.'});}
it('falha da consulta de prévia não é apresentada como escrita incerta ou replay disponível',async()=>{const fallback=stubRpc(),rpc=vi.fn<Rpc>(async(m,p,s)=>{if(m==='preview_personal_recurrence_command')throw TypeError('offline');return fallback(m,p,s);}),user=setup(rpc);await user.click(screen.getByRole('button',{name:'Abrir operação fictícia'}));await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(await screen.findByRole('alert')).toHaveTextContent('Esta consulta não enviou uma nova escrita');expect(screen.queryByRole('button',{name:'Recuperar pedido original'})).not.toBeInTheDocument();expect(rpc.mock.calls.some(([m])=>m==='create_personal_recurrence')).toBe(false);});
it('somente confirmação explícita grava; duplo clique não duplica e recibo não espera consulta atual',async()=>{
 const rpc=vi.fn(stubRpc(async(p,c)=>receiptFor(p,c))),user=setup(rpc);await review(user);
 expect(rpc.mock.calls.filter(c=>c[0]==='create_personal_recurrence')).toHaveLength(0);
 expect(screen.getByText('29/02/2028')).toBeInTheDocument();expect(screen.getByText('31/03/2028')).toBeInTheDocument();
 await user.dblClick(screen.getByRole('button',{name:'Confirmar decisão'}));await screen.findByRole('heading',{name:'Decisão confirmada.'});
 expect(rpc.mock.calls.filter(c=>c[0]==='create_personal_recurrence')).toHaveLength(1);
 const close=screen.getByRole('button',{name:'Conferir recorrências'});await waitFor(()=>expect(close).toBeEnabled());await user.click(close);expect(screen.getByRole('button',{name:'Abrir operação fictícia'})).toHaveFocus();
});
it('resultado incerto sobrevive à navegação e outra intenção não substitui o UUID/payload',async()=>{
 let n=0;const rpc=vi.fn(stubRpc(async(p,c)=>{if(++n===1)throw TypeError('offline');return receiptFor(p,c,true);})),user=setup(rpc);await review(user);await user.click(screen.getByRole('button',{name:'Confirmar decisão'}));
 await screen.findByRole('button',{name:'Recuperar pedido original'});await user.click(screen.getByRole('button',{name:'Minimizar e consultar registros'}));await user.click(screen.getByRole('link',{name:'Ir para outra tela'}));await user.click(screen.getByRole('button',{name:'Abrir operação fictícia'}));
 await user.click(screen.getByRole('button',{name:'Recuperar pedido original'}));await screen.findByText('Pedido recuperado por replay.');
 const writes=rpc.mock.calls.filter(c=>c[0]==='create_personal_recurrence');expect(writes).toHaveLength(2);expect(writes[0][1]).toEqual(writes[1][1]);expect(rpc.mock.calls.some(c=>c[0]==='get_personal_recurrence_receipt')).toBe(false);
});
it('recusa anterior ao replay não apaga a incerteza de uma tentativa anterior',async()=>{
 let n=0;const rpc=vi.fn(stubRpc(async(p,c)=>{if(++n===1)throw TypeError('Resposta perdida');if(n===2)throw{code:'42501',message:'S4_RESOURCE_NOT_AVAILABLE'};return receiptFor(p,c,true);})),user=setup(rpc);await review(user);await user.click(screen.getByRole('button',{name:'Confirmar decisão'}));await screen.findByRole('button',{name:'Recuperar pedido original'});await user.click(screen.getByRole('button',{name:'Recuperar pedido original'}));await screen.findByRole('button',{name:'Recuperar pedido original'});expect(screen.queryByRole('button',{name:'Voltar aos campos'})).not.toBeInTheDocument();await user.click(screen.getByRole('button',{name:'Minimizar e consultar registros'}));await user.click(screen.getByRole('button',{name:'Abrir operação fictícia'}));await user.click(screen.getByRole('button',{name:'Recuperar pedido original'}));await screen.findByText('Pedido recuperado por replay.');const writes=rpc.mock.calls.filter(([m])=>m==='create_personal_recurrence');expect(writes.length).toBe(3);expect(JSON.stringify(writes[0][1])===JSON.stringify(writes[1][1])&&JSON.stringify(writes[1][1])===JSON.stringify(writes[2][1])).toBe(true);expect(rpc.mock.calls.filter(([m])=>m==='preview_personal_recurrence_command').length).toBe(1);
});
it('conflito contratual após lookup permite nova revisão explícita, sem reutilizar a confirmação antiga',async()=>{let n=0;const rpc=vi.fn(stubRpc(async(p,c)=>{if(++n===1)throw TypeError('Resposta perdida');if(n===2)throw{code:'55000',message:'S4_REVIEW_CONFLICT'};return receiptFor(p,c);})),user=setup(rpc);await review(user);await user.click(screen.getByRole('button',{name:'Confirmar decisão'}));await user.click(await screen.findByRole('button',{name:'Recuperar pedido original'}));await user.click(await screen.findByRole('button',{name:'Atualizar prévia e revisar'}));await screen.findByRole('button',{name:'Confirmar decisão'});expect(n).toBe(2);await user.click(screen.getByRole('button',{name:'Confirmar decisão'}));await screen.findByRole('heading',{name:'Decisão confirmada.'});const posts=rpc.mock.calls.filter(([m])=>m==='create_personal_recurrence');expect(posts[0][1].p_request_id===posts[1][1].p_request_id).toBe(true);expect(posts[2][1].p_request_id!==posts[1][1].p_request_id).toBe(true);});
it('revisão obsoleta invalida a confirmação e exige nova prévia e novo ato de confirmar',async()=>{
 let n=0;const rpc=vi.fn(stubRpc(async(p,c)=>{if(++n===1)throw{code:'55000',message:'S4_REVIEW_CONFLICT'};return receiptFor(p,c);})),user=setup(rpc);await review(user);await user.click(screen.getByRole('button',{name:'Confirmar decisão'}));
 await screen.findByText(/As informações mudaram/);expect(screen.queryByRole('button',{name:'Confirmar decisão'})).not.toBeInTheDocument();
 expect(rpc.mock.calls.filter(c=>c[0]==='preview_personal_recurrence_command')).toHaveLength(1);
 await user.click(screen.getByRole('button',{name:'Atualizar prévia e revisar'}));await screen.findByRole('button',{name:'Confirmar decisão'});expect(n).toBe(1);await user.click(screen.getByRole('button',{name:'Confirmar decisão'}));await screen.findByRole('heading',{name:'Decisão confirmada.'});
 const writes=rpc.mock.calls.filter(c=>c[0]==='create_personal_recurrence');expect(writes[0][1].p_request_id).not.toBe(writes[1][1].p_request_id);
});
it('falha de integridade não exibe recibo nem sucesso',async()=>{
 const rpc=vi.fn(stubRpc(async()=>{throw{code:'23514',message:'S4_INTEGRITY_ERROR'};})),user=setup(rpc);await review(user);await user.click(screen.getByRole('button',{name:'Confirmar decisão'}));await screen.findByText(/O Financeiro recusou a operação/);expect(screen.queryByRole('heading',{name:'Decisão confirmada.'})).not.toBeInTheDocument();expect(rpc.mock.calls.filter(c=>c[0]==='create_personal_recurrence')).toHaveLength(1);
});
it('não salva pedido/rascunho em storage e resposta tardia da sessão anterior é descartada',async()=>{
 const storage=vi.spyOn(Storage.prototype,'setItem');let finish:((v:unknown)=>void)|undefined,last:Params={};const rpc=vi.fn(stubRpc(async(p)=>{last=p;return new Promise(resolve=>{finish=resolve;});}));
 function Session(){const [actor,setActor]=useState(ids.space);return <RecurrenceOperationHost key={actor} space={actor} rpc={rpc} signOut={()=>setActor(ids.other)}><p>{actor===ids.space?'Sessão A':'Sessão B'}</p><Launch/></RecurrenceOperationHost>;}
 render(<StrictMode><MemoryRouter><PreferencesProvider><Session/></PreferencesProvider></MemoryRouter></StrictMode>);const user=userEvent.setup();await review(user);await user.click(screen.getByRole('button',{name:'Confirmar decisão'}));await waitFor(()=>expect(finish).toBeTypeOf('function'));await user.click(screen.getByRole('button',{name:'Sair desta sessão'}));finish?.(receiptFor(last));await screen.findByText('Sessão B');expect(screen.queryByRole('heading',{name:'Decisão confirmada.'})).not.toBeInTheDocument();expect(storage).not.toHaveBeenCalled();storage.mockRestore();
});

it('retorna foco ao acionador explícito mesmo quando o clique não o tornou ativo',async()=>{const user=setup(stubRpc()),trigger=screen.getByRole('button',{name:'Abrir operação fictícia'});screen.getByRole('link',{name:'Ir para outra tela'}).focus();fireEvent.click(trigger);expect(await screen.findByRole('heading',{name:'Nova recorrência fictícia'})).toHaveFocus();await user.keyboard('{Escape}');await waitFor(()=>expect(trigger).toHaveFocus());});

it('C05 é o primeiro draft e mostra a data mesmo com consultas de opções pendentes',async()=>{
 const fallback=stubRpc(),wire=occurrenceWire();wire.nominal_on='2028-02-29';wire.adjusted_on='2028-02-29';
 const rpc=vi.fn<Rpc>(async(m,p,s)=>{
  if(m==='get_personal_recurrence_occurrence')return wire;
  if(m==='list_personal_categories'||m==='get_personal_cards')return new Promise((_resolve,reject)=>s?.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true}));
  return fallback(m,p,s);
 });
 render(<StrictMode><MemoryRouter><PreferencesProvider><RecurrenceOperationHost rpc={rpc} space={ids.space} signOut={vi.fn()}><OccurrenceDetail rpc={rpc} snapshot={snapshot} occurrenceKey={key} close={vi.fn()}/></RecurrenceOperationHost></PreferencesProvider></MemoryRouter></StrictMode>);
 const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Reagendar'}));
 expect(screen.getByRole('dialog',{name:'Reagendar'})).toBeVisible();expect(screen.getByLabelText('Nova data ajustada')).toHaveValue('2028-02-29');
 expect(rpc.mock.calls.some(([m])=>m==='reschedule_personal_recurrence_occurrence')).toBe(false);
 await user.keyboard('{Escape}');expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('um pedido incerto anterior reabre seu próprio draft em vez de aceitar C05',async()=>{
 let n=0;const rpc=vi.fn(stubRpc(async(p,c)=>{if(++n===1)throw TypeError('offline');return receiptFor(p,c,true);}));
 render(<StrictMode><MemoryRouter><PreferencesProvider><RecurrenceOperationHost rpc={rpc} space={ids.space} signOut={vi.fn()}><Launch/><RescheduleLaunch rpc={rpc}/></RecurrenceOperationHost></PreferencesProvider></MemoryRouter></StrictMode>);
 const user=userEvent.setup();await review(user);await user.click(screen.getByRole('button',{name:'Confirmar decisão'}));await screen.findByRole('button',{name:'Recuperar pedido original'});
 await user.click(screen.getByRole('button',{name:'Minimizar e consultar registros'}));await user.click(screen.getByRole('button',{name:'Abrir C05 fictício'}));
 expect(screen.queryByLabelText('Nova data ajustada')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Recuperar pedido original'})).toBeVisible();
 await user.click(screen.getByRole('button',{name:'Recuperar pedido original'}));await screen.findByText('Pedido recuperado por replay.');
 const writes=rpc.mock.calls.filter(([m])=>m==='create_personal_recurrence');expect(writes).toHaveLength(2);expect(writes[0][1]).toEqual(writes[1][1]);expect(rpc.mock.calls.some(([m])=>m==='reschedule_personal_recurrence_occurrence')).toBe(false);
});
