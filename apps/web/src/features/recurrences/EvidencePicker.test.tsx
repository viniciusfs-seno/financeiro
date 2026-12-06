import {render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect,test,vi} from 'vitest';
import {PreferencesProvider} from '../../components/preferences';
import {EvidencePicker} from './EvidencePicker';
import {readOccurrence} from './contracts';
import {ids,key,snapshot,occurrenceWire,cardsWire,day} from './test-fixtures';
import {readCards} from '../cards/contracts';
function page(){return{version:1,space_id:ids.space,from:day,to:day,as_of:day,timezone:'UTC',next_cursor:{after:'first'},items:[{id:ids.entry,space_id:ids.space,kind:'expense',effective_on:day,description:'Evidência fictícia selecionada',origin:'manual',created_at:day,created_by:ids.user,amount_minor:'4000',classifiable:true,line_id:ids.event,category_id:null,category_name:null,category_archived_at:null,revision:'1',corrections:[],lines:[{id:ids.line,account_id:ids.account,account_name:'Conta fictícia',account_kind:'asset',archived_at:null,amount_minor:'-4000'},{id:ids.event,account_id:ids.other,account_name:'Despesa técnica',account_kind:'expense',archived_at:null,amount_minor:'4000'}]}]};}
test('failed next page clears hidden evidence selection instead of preserving an invisible write payload',async()=>{const rpc=vi.fn().mockResolvedValueOnce(page()).mockRejectedValueOnce(TypeError('offline')),change=vi.fn(),user=userEvent.setup();render(<PreferencesProvider><EvidencePicker rpc={rpc} snapshot={snapshot} occurrence={readOccurrence(occurrenceWire(),key)} cards={[]} readOrigins={async()=>[]} replacement={false} change={change}/></PreferencesProvider>);await user.click(await screen.findByRole('checkbox',{name:/Evidência fictícia selecionada/}));expect(change.mock.calls.at(-1)?.[0]).toHaveLength(1);await user.click(screen.getByRole('button',{name:'Carregar mais pagamentos'}));await screen.findByRole('alert');await waitFor(()=>expect(change.mock.calls.at(-1)?.[0]).toEqual([]));expect(screen.queryByRole('checkbox',{name:/Evidência fictícia selecionada/})).not.toBeInTheDocument();});

test.each([false,true])('card candidates respect inclusive dates without losing a filtered page cursor; replacement=%s',async replacement=>{
 const transaction=(id:string,on:string,description:string)=>({id,kind:'purchase',entry_id:ids.event,amount_minor:'4000',effective_on:on,description,account_id:ids.account,installment_count:1,purchase_root_id:null,reversal_of:null,category_id:null,corrected:false,items:[]});
 const old=transaction(ids.other,'2027-12-31','Compra anterior ao período');
 const start=transaction(ids.entry,'2028-01-01','Compra no início inclusivo'),end=transaction(ids.line,day,'Compra no fim inclusivo');
 const wire=(transactions:ReturnType<typeof transaction>[],next:string|null)=>({...cardsWire(),cards:[{id:ids.account,revision:'1',liability_account_id:ids.other,settings:{name:'Cartão fictício',limit_minor:null,preferred_account_id:null,archived:false},cycles:[],agenda:{invoices:[],applications:[],net_liability_minor:'0'},due_minor:'0',credit_minor:'0',transactions,next_cursor:next}]});
 const first=wire([old],old.id),second=wire([start,end],null);
 const rpc=vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second),change=vi.fn(),readOrigins=vi.fn(async()=>[]),user=userEvent.setup();
 const raw=occurrenceWire();raw.conditions.payment={medium:'card',account_id:null,card_id:ids.account};const occurrence=readOccurrence(raw,key);
 const previous={allocation_id:ids.allocation,origin_id:ids.version,amount_minor:'4000',valid_at_cutoff:false,source:{canonical_id:ids.segment,descendants:[{id:old.id},{id:start.id},{id:end.id}]}} as unknown as NonNullable<Parameters<typeof EvidencePicker>[0]['previous']>;
 render(<PreferencesProvider><EvidencePicker rpc={rpc} snapshot={snapshot} occurrence={occurrence} cards={readCards(first,ids.space).cards} readOrigins={readOrigins} previous={replacement?previous:undefined} replacement={replacement} change={change}/></PreferencesProvider>);
 expect(screen.getByLabelText('Registros desde')).toHaveValue('2028-01-01');
 await screen.findByText('Nenhum candidato nesta página/período. Isso não comprova ausência de registros em outro período.');
 expect(screen.queryByRole('checkbox',{name:/Compra anterior/})).not.toBeInTheDocument();expect(readOrigins).toHaveBeenCalledWith('card_purchase',[],expect.any(AbortSignal));
 await user.click(screen.getByRole('button',{name:'Carregar mais pagamentos'}));
 const firstChoice=await screen.findByRole('checkbox',{name:/Compra no início inclusivo/});expect(screen.getByRole('checkbox',{name:/Compra no fim inclusivo/})).toBeEnabled();
 expect(rpc.mock.calls[1][1]).toMatchObject({p_from:'2028-01-01',p_as_of:day,p_before:old.id});
 await user.click(firstChoice);expect(change.mock.calls.at(-1)?.[0]).toEqual([{origin:{kind:'card_purchase',transaction_id:start.id},amount_minor:'4000',expected_origin_revision:'0',replaces_allocation_id:replacement?ids.allocation:null}]);
 expect(screen.queryByRole('checkbox',{name:/Compra anterior/})).not.toBeInTheDocument();
});
