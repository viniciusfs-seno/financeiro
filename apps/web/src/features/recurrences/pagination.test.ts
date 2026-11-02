import {act,renderHook} from '@testing-library/react';
import {expect,test,vi} from 'vitest';
import {useRecurrencePage} from './useRecurrencePage';
import {readCalendar,keyString} from './contracts';
import {calendarWire,ids,item} from './test-fixtures';
const first=()=>{const p=calendarWire();p.next_cursor={after:'first'};p.coverage.page.has_more=true;return p;};
const identify=(v:ReturnType<typeof item>)=>keyString(v.key);
test('complete interval with another page is not complete delivery; cursor conflict discards prior values',async()=>{
 let respond!:(v:unknown)=>void;const initial=new Promise(resolve=>{respond=resolve;});const rpc=vi.fn().mockReturnValueOnce(initial).mockRejectedValueOnce({code:'55000',message:'S4_CURSOR_CONFLICT'});
 const hook=renderHook(()=>useRecurrencePage(rpc,'get_personal_recurrence_calendar',{},ids.space,0,readCalendar,identify));expect(hook.result.current.loading).toBe(true);
 await act(async()=>{respond(first());});expect(hook.result.current.data?.items).toHaveLength(1);expect(hook.result.current.data?.next_cursor).not.toBeNull();
 await act(async()=>{hook.result.current.more();});expect(hook.result.current.error).toBe(true);expect(hook.result.current.data).toBeNull();
});
test('duplicate K across pages fails rather than hiding a cursor inconsistency',async()=>{
 let respond!:(v:unknown)=>void;const initial=new Promise(resolve=>{respond=resolve;});const rpc=vi.fn().mockReturnValueOnce(initial).mockResolvedValueOnce(calendarWire());
 const hook=renderHook(()=>useRecurrencePage(rpc,'get_personal_recurrence_calendar',{},ids.space,0,readCalendar,identify));
 await act(async()=>{respond(first());});expect(hook.result.current.loading).toBe(false);
 await act(async()=>{hook.result.current.more();});expect(hook.result.current.error).toBe(true);expect(hook.result.current.data).toBeNull();
});
