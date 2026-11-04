import {render,screen,waitFor,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect,it,vi} from 'vitest';
import {PreferencesProvider} from '../../components/preferences';
import {SeriesForm,OccurrenceForm} from './forms';
import {readSeriesPage,readOccurrence} from './contracts';
import {ids,day,key,snapshot,stubRpc,seriesWire,occurrenceWire,calendarWire,item} from './test-fixtures';

it('C01: criação com V desconhecido preserva null e zero fixo é explícito',async()=>{
 const submit=vi.fn(),user=userEvent.setup();render(<PreferencesProvider><SeriesForm command="C01" rpc={stubRpc()} snapshot={snapshot} submit={submit}/></PreferencesProvider>);
 await user.type(screen.getByLabelText('Nome'),'Série fictícia');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit.mock.calls[0][0].args.p_terms.forecast).toEqual({mode:'unknown',amount_minor:null});
 await user.selectOptions(screen.getByLabelText('Qualificação do valor previsto'),'fixed');await user.type(screen.getByLabelText('Valor previsto (R$)'),'0,00');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit.mock.calls[1][0].args.p_terms.forecast).toEqual({mode:'fixed',amount_minor:'0'});
});
for(const command of ['C02','C03','C04'] as const)it(`${command}: segmento/ordinal da data escolhida; direção fixa e prévia antes de escrita`,async()=>{
 const submit=vi.fn(),user=userEvent.setup(),rpc=vi.fn(stubRpc());render(<PreferencesProvider><SeriesForm command={command} rpc={rpc} snapshot={snapshot} submit={submit} series={readSeriesPage(seriesWire(),ids.space).items[0]}/></PreferencesProvider>);
 const nominal=screen.getByLabelText('Escolher uma data nominal');await within(nominal).findByRole('option',{name:/31\/01\/2028/});await user.selectOptions(nominal,`${ids.segment}:0`);
 if(command!=='C04')expect(screen.getByLabelText('Direção')).toBeDisabled();
 if(command==='C02')await user.selectOptions(screen.getByLabelText('Natureza'),'subscription');
 if(command==='C04')await user.selectOptions(screen.getByLabelText('Ação na série'),'cancel');
 await user.type(screen.getByLabelText('Motivo da decisão'),'Revisão explícita fictícia');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));await waitFor(()=>expect(submit).toHaveBeenCalledOnce());
 const args=submit.mock.calls[0][0].args;expect(args.p_segment_id).toBe(ids.segment);if(command==='C03')expect(args.p_cutoff_on).toBe(day);else expect(args.p_from_ordinal).toBe('0');if(command==='C04')expect(args.p_until_ordinal).toBeNull();expect(rpc.mock.calls.every(c=>!c[0].startsWith('revise_')&&!c[0].startsWith('set_'))).toBe(true);
});
it('C14 não permite direction/nature individualmente nem envia esses campos no override',async()=>{
 const submit=vi.fn(),user=userEvent.setup();render(<PreferencesProvider><OccurrenceForm command="C14" rpc={stubRpc()} snapshot={snapshot} submit={submit} occurrence={readOccurrence(occurrenceWire(),key)}/></PreferencesProvider>);
 expect(screen.getByLabelText('Direção')).toBeDisabled();expect(screen.getByLabelText('Natureza')).toBeDisabled();await user.type(screen.getByLabelText('Motivo da decisão'),'Exceção fictícia');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit.mock.calls[0][0].args.p_override).not.toHaveProperty('direction');expect(submit.mock.calls[0][0].args.p_override).not.toHaveProperty('nature');
});
for(const command of ['C06','C07','C08','C09'] as const)it(`${command}: condições explícitas e D nunca é inferido de V`,async()=>{
 const submit=vi.fn(),user=userEvent.setup(),wire=occurrenceWire();if(command==='C08')wire.due={mode:'confirmed',amount_minor:'10000'};
 if(command==='C09'){wire.intent='waived';wire.attendance.state='waived';}
 render(<PreferencesProvider><OccurrenceForm command={command} rpc={stubRpc()} snapshot={snapshot} submit={submit} occurrence={readOccurrence(wire,key)}/></PreferencesProvider>);
 if(command==='C06'||command==='C08')await user.type(screen.getByLabelText('Novo valor devido confirmado (R$)'),'40,00');
 if(command==='C07'||command==='C08')await user.click(screen.getByRole('checkbox'));
 await user.type(screen.getByLabelText('Motivo da decisão'),'Decisão explícita fictícia');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));
 const args=submit.mock.calls[0][0].args;if(command==='C09')expect(args.p_due).toEqual({mode:'unknown',amount_minor:null});if(command==='C06'||command==='C08')expect(args.p_due_minor).toBe('4000');if(command==='C07')expect(args.p_supplier_waiver_confirmed).toBe(true);
});
it('valor devido zero é recusado no formulário sem executar a intenção',async()=>{
 const submit=vi.fn(),user=userEvent.setup();render(<PreferencesProvider><OccurrenceForm command="C06" rpc={stubRpc()} snapshot={snapshot} submit={submit} occurrence={readOccurrence(occurrenceWire(),key)}/></PreferencesProvider>);
 await user.type(screen.getByLabelText('Novo valor devido confirmado (R$)'),'0,00');await user.type(screen.getByLabelText('Motivo da decisão'),'Não é dispensa');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit).not.toHaveBeenCalled();expect(screen.getByRole('alert')).toHaveTextContent('positivo');
});
it('C03 preenche frequência, âncora e fim do segmento escolhido, independentemente da ordem UUID',async()=>{
 const wire=seriesWire();wire.items[0].segments[0].frequency='weekly';wire.items[0].segments[0].nominal_end='2028-04-01';
 wire.items[0].segments.push({...wire.items[0].segments[0],id:ids.other,frequency:'yearly',nominal_start:'2027-01-01',anchor_on:'2027-01-01',nominal_end:'2028-01-01'});
 const slot=item();slot.key={...key,ordinal:'1'};slot.nominal_on='2028-02-07';slot.adjusted_on=slot.nominal_on;
 const fallback=stubRpc(),rpc:typeof fallback=async(m,p,s)=>m==='get_personal_recurrence_calendar'?calendarWire([slot]):fallback(m,p,s),submit=vi.fn(),user=userEvent.setup();
 render(<PreferencesProvider><SeriesForm command="C03" rpc={rpc} snapshot={snapshot} submit={submit} series={readSeriesPage(wire,ids.space).items[0]}/></PreferencesProvider>);
 expect(screen.getByLabelText('Frequência')).toHaveValue('weekly');await screen.findByRole('option',{name:/07\/02\/2028/});await user.selectOptions(screen.getByLabelText('Escolher uma data nominal'),`${ids.segment}:1`);expect(screen.getByLabelText('Âncora do calendário')).toHaveValue(day);expect(screen.getByLabelText('Data inicial')).toHaveValue('2028-02-07');expect(screen.getByLabelText('Data final exclusiva (opcional)')).toHaveValue('2028-04-01');await user.type(screen.getByLabelText('Motivo da decisão'),'Calendário revisado explicitamente');await user.click(screen.getByRole('button',{name:'Consultar prévia'}));expect(submit.mock.calls[0][0].args.p_schedule).toEqual({frequency:'weekly',anchor_on:day,starts_on:'2028-02-07',ends_before:'2028-04-01'});
});
