import { act,render,screen,waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect,it,vi } from 'vitest';
import { PreferencesProvider } from '../../components/preferences';
import type { AccountSnapshot } from '../../auth/contracts';
import type { Rpc } from '../ledger/contracts';
import { Cards } from './Cards';

const space='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',card='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const account='cccccccc-cccc-4ccc-8ccc-cccccccccccc',invoice='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const snapshot:AccountSnapshot={space_id:space,space_name:'Espaço fictício',timezone:'UTC',as_of:'2026-10-16',total_balance_minor:'100000',opening:null,
 accounts:[{id:account,name:'Conta fictícia',currency:'BRL',balance_minor:'100000',archived_at:null}]};
const view=(revision='1',cash='100000')=>({version:1,space_id:space,as_of:snapshot.as_of,today:snapshot.as_of,from:'2026-10-01',horizon:'2026-11-30',
 cash_minor:cash,cash_flow_minor:'0',consumption_minor:'10000',card_consumption_minor:'10000',card_obligations_minor:'10000',card_credit_minor:'0',projected_cash_minor:(BigInt(cash)-10000n).toString(),
 cards:[{id:card,liability_account_id:card,revision,settings:{name:'Cartão fictício',limit_minor:null,preferred_account_id:account,archived:false},
 cycles:[{id:account,effective_from:'1900-01-01',closing_day:10,due_day:17}],transactions:[],next_cursor:null,due_minor:'10000',credit_minor:'0',
 agenda:{net_liability_minor:'10000',applications:[],invoices:[{id:invoice,starts_on:'2026-10-10',closes_on:'2026-11-10',due_on:'2026-11-17',raw_minor:'10000',remaining_minor:'10000'}]}}]});

it('preserva formulário aberto e sua revisão original durante atualização de saldo em segundo plano',async()=>{
 const user=userEvent.setup();let refreshing=false;let finish!: (value:unknown)=>void;
 const rpc=vi.fn<Rpc>(async method=>{
  if(method==='list_personal_categories')return {version:1,space_id:space,items:[],next_cursor:null};
  if(method==='preview_personal_card')throw {details:'CARD_REVISION_CONFLICT'};
  return refreshing ? new Promise(resolve=>{finish=resolve;}) : view();
 });
 const tree=(snap:AccountSnapshot)=><MemoryRouter initialEntries={[`/app/cartoes?cartao=${card}`]}><PreferencesProvider><Cards rpc={rpc} snapshot={snap} signOut={()=>undefined} afterWrite={async()=>undefined} /></PreferencesProvider></MemoryRouter>;
 const rendered=render(tree(snapshot));await user.click(await screen.findByRole('button',{name:/Pagar fatura de/}));
 const field=screen.getByLabelText('Valor em reais',{exact:true});await user.type(field,'80,00');
 refreshing=true;rendered.rerender(tree({...snapshot,total_balance_minor:'200000'}));
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(screen.getByLabelText('Valor em reais',{exact:true})).toBe(field);expect(field).toHaveValue('80,00');
 await act(async()=>finish(view('2','200000')));
 expect(screen.getByLabelText('Valor em reais',{exact:true})).toBe(field);expect(field).toHaveValue('80,00');
 await user.click(screen.getByRole('button',{name:'Revisar operação'}));
 await waitFor(()=>expect(rpc.mock.calls.find(([method])=>method==='preview_personal_card')?.[1].p_expected_revision).toBe('1'));
 expect(screen.getByRole('button',{name:'Confirmar registro'})).toBeDisabled();
});
