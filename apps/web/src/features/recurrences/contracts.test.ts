import {expect,it} from 'vitest';
import {readCalendar,readHistory,readOccurrence,readSeriesPage,readTerms,natural} from './contracts';
import {ids,key,item,terms,seriesWire,calendarWire,occurrenceWire,historyWire} from './test-fixtures';
it('separa V desconhecido de zero explícito e D positivo de zero',()=>{
 expect(readTerms(terms).forecast.amount_minor).toBeNull();expect(readTerms({...terms,forecast:{mode:'fixed',amount_minor:'0'}}).forecast.amount_minor).toBe('0');
 expect(()=>readTerms({...terms,forecast:{mode:'unknown',amount_minor:'0'}})).toThrow();
 expect(()=>readOccurrence({...occurrenceWire(),due:{mode:'confirmed',amount_minor:'0'}},key)).toThrow();
});
for(const value of [1,1.5,'01','-1','1e3','9223372036854775808'])it(`recusa ordinal/revisão não canônico ${String(value)}`,()=>expect(()=>natural(value)).toThrow());
it('preserva dinheiro acima de MAX_SAFE_INTEGER como texto sem arredondar',()=>{
 const o=occurrenceWire();o.attendance.gross_effective_minor='18014398509481987';o.attendance.confirmed_remaining_minor='1';
 expect(readOccurrence(o,key).attendance.gross_effective_minor).toBe('18014398509481987');
});
it('recusa série e histórico de outro espaço e envelope legado',()=>{
 const s=seriesWire();s.items[0].space_id=ids.other;expect(()=>readSeriesPage(s,ids.space)).toThrow();
 const h=historyWire();h.items[0].space_id=ids.other;expect(()=>readHistory(h,ids.space)).toThrow();
 expect(()=>readCalendar({...calendarWire(),version:1})).toThrow();
});
it('completude do intervalo permite páginas futuras, mas cursor/has_more devem concordar',()=>{
 const p=calendarWire();p.next_cursor={after:key};p.coverage.page.has_more=true;
 expect(readCalendar(p).coverage.interval_evaluation).toBe('complete');expect(readCalendar(p).next_cursor).not.toBeNull();
 expect(()=>readCalendar({...p,next_cursor:null})).toThrow();expect(()=>readCalendar({...p,coverage:{...p.coverage,interval_evaluation:'partial'}})).toThrow();
});
it('recusa K duplicada e resposta de ocorrência para outra chave',()=>{
 expect(()=>readCalendar(calendarWire([item(),item()]))).toThrow();expect(()=>readOccurrence({...occurrenceWire(),key:{...key,ordinal:'1'}},key)).toThrow();
});
it('não transforma prova invalidada ou projeção incompleta em integral',()=>{
 const v=occurrenceWire();v.attendance.state='needs_review';v.attendance.needs_review=true;v.attendance.reasons=['CLOSURE_PROOF_INVALID'];v.closure.requested_event_id=ids.event;
 const read=readOccurrence(v,key);expect(read.attendance.state).toBe('needs_review');expect(read.closure.current_valid).toBe(false);expect(read.due.amount_minor).toBeNull();
});
it('recusa prova de estorno malformada antes de renderizar valores e controles',()=>{
 const v=occurrenceWire();v.evidence=[{allocation_id:ids.event,origin_revision:'1',amount_minor:'100',valid_at_cutoff:false,source:{kind:'card_purchase',canonical_id:ids.event,effective:true,amount_minor:'100',effective_on:'2028-01-31',descendants:[],refunds:[{id:ids.event,amount_minor:100,effective_on:'2028-01-31',effective:true}]}}];expect(()=>readOccurrence(v,key)).toThrow();
});
