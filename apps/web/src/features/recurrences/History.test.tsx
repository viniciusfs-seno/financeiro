import {act,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect,test} from 'vitest';
import {PreferencesProvider} from '../../components/preferences';
import type {Rpc} from '../ledger/contracts';
import {RecurrenceOperationHost} from './OperationHost';
import {OccurrenceDetail} from './Recurrences';
import {ids,key,snapshot,stubRpc,historyWire,receiptFor} from './test-fixtures';
test('history keeps the last selected receipt and closing it invalidates outstanding reads',async()=>{
 const completions:((v:unknown)=>void)[]=[],fallback=stubRpc(),history=historyWire();history.items.push({...history.items[0],id:ids.version,operation_id:ids.other,reason:'Segunda decisão fictícia'});
 const rpc:Rpc=async(m,p,s)=>m==='get_personal_recurrence_history'?history:m==='get_personal_recurrence_receipt'?new Promise(resolve=>completions.push(resolve)):fallback(m,p,s);
 const receipt=(request:string)=>receiptFor({p_request_id:request,p_review:{dependencies:{proposal:{}}}});
 // Finish the immediate Q04/Q05 fixture reads before controlling the deliberately
 // pending Q06 responses; their order is the subject of this regression.
 await act(async()=>{render(<PreferencesProvider><RecurrenceOperationHost rpc={rpc} space={ids.space} signOut={()=>{}}><OccurrenceDetail rpc={rpc} snapshot={snapshot} occurrenceKey={key} close={()=>{}}/></RecurrenceOperationHost></PreferencesProvider>);});const user=userEvent.setup();const buttons=screen.getAllByRole('button',{name:'Ver recibo desta decisão'});await user.click(buttons[0]);await user.click(buttons[1]);await act(async()=>{completions[1](receipt(ids.other));});expect(screen.getByRole('region',{name:'Recibo histórico'}).textContent?.includes(ids.other)).toBe(true);await act(async()=>{completions[0](receipt(ids.event));});expect(screen.getByRole('region',{name:'Recibo histórico'}).textContent?.includes(ids.other)).toBe(true);
 await user.click(buttons[0]);await user.click(screen.getByRole('button',{name:'Fechar recibo histórico'}));await act(async()=>{completions[2](receipt(ids.event));});expect(screen.queryByRole('region',{name:'Recibo histórico'})).not.toBeInTheDocument();
});
