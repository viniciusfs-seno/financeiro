import {render,screen,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect,it,vi} from 'vitest';
import {MuseIntegration,readingTerms} from './MuseIntegration';
import type {AccountSnapshot} from '../../auth/contracts';
import type {Params,Rpc} from '../ledger/contracts';

const space='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',account='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',key='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const snapshot:AccountSnapshot={space_id:space,space_name:'Espaço fictício',timezone:'America/Sao_Paulo',as_of:'2026-12-06',total_balance_minor:'0',opening:null,
 accounts:[{id:account,name:'Conta corrente',currency:'BRL',balance_minor:'0',archived_at:null}]};
const token='fin_muse_'+'a'.repeat(64);

function api({failFirstCreate=false}={}){
 const keys:Params[]=[];let creates=0;
 const rpc=vi.fn<Rpc>(async(method,p)=>{
  if(method==='list_integration_clients')return {version:1,space_id:space,items:structuredClone(keys)};
  if(method==='create_integration_client'){
   if(failFirstCreate&&creates++===0)throw TypeError('offline');
   keys.push({id:key,label:p.p_label,default_account_name:'Conta corrente',can_read_movements:false,can_create_categories:false,can_correct_entries:false,created_at:'2026-12-06T12:00:00Z',last_used_at:null,revoked_at:null});
   return {version:1,client_id:key,token,replayed:false};
  }
  if(method==='set_integration_client_reading'){keys[0].can_read_movements=p.p_enabled;return {version:1};}
  if(method==='set_integration_client_permissions'){keys[0].can_create_categories=p.p_create_categories;keys[0].can_correct_entries=p.p_correct_entries;return {version:1};}
  throw Error('Unexpected RPC '+method);
 });
 return rpc;
}

it('gera a chave uma vez, reaproveita o pedido incerto e mantém a leitura desligada por padrão',async()=>{
 const rpc=api({failFirstCreate:true}),user=userEvent.setup();
 render(<MuseIntegration rpc={rpc} snapshot={snapshot}/>);
 await screen.findByText('Nenhuma chave criada.');
 expect(screen.getByText(/Neste ambiente local/)).toBeTruthy();
 await user.click(screen.getByRole('button',{name:'Gerar chave para o Muse'}));
 await screen.findByText(/Resultado incerto/);
 await user.click(screen.getByRole('button',{name:'Gerar chave para o Muse'}));
 expect(await screen.findByText(token)).toBeTruthy();
 const creates=rpc.mock.calls.filter(([m])=>m==='create_integration_client');
 expect(creates).toHaveLength(2);expect(creates[0][1].p_request_id).toBe(creates[1][1].p_request_id);
 expect(creates[1][1]).toMatchObject({p_label:'Muse no WhatsApp',p_default_account_id:account});
 await user.click(screen.getByRole('button',{name:'Já guardei a chave'}));
 expect(screen.queryByText(token)).toBeNull();
 expect(await screen.findByText('desligada')).toBeTruthy();
});

it('só liga a leitura depois de mostrar o que vai para a Meta e da confirmação explícita',async()=>{
 const rpc=api(),user=userEvent.setup();
 render(<MuseIntegration rpc={rpc} snapshot={snapshot}/>);
 await user.click(await screen.findByRole('button',{name:'Gerar chave para o Muse'}));
 await user.click(await screen.findByRole('button',{name:/Permitir que o Muse leia/}));
 const notice=screen.getByRole('region',{name:'Antes de ligar a leitura'});
 for(const part of [/O que passa a ser enviado/,/Vantagens/,/tratados pela Meta/,/não apaga o que já foi enviado/])expect(within(notice).getByText(part)).toBeTruthy();
 const enable=within(notice).getByRole('button',{name:'Ligar leitura'});
 expect((enable as HTMLButtonElement).disabled).toBe(true);
 await user.click(within(notice).getByRole('checkbox',{name:/Li e entendo/}));
 await user.click(enable);
 expect(await screen.findByText('ligada')).toBeTruthy();
 const reading=rpc.mock.calls.filter(([m])=>m==='set_integration_client_reading');
 expect(reading).toHaveLength(1);expect(reading[0][1]).toMatchObject({p_client_id:key,p_enabled:true,p_terms_version:readingTerms});
});

it('liga as permissões extras uma a uma, desligadas por padrão',async()=>{
 const rpc=api(),user=userEvent.setup();
 render(<MuseIntegration rpc={rpc} snapshot={snapshot}/>);
 await user.click(await screen.findByRole('button',{name:'Gerar chave para o Muse'}));
 const create=await screen.findByRole('checkbox',{name:/Criar categorias/});
 expect((create as HTMLInputElement).checked).toBe(false);
 expect((screen.getByRole('checkbox',{name:/Corrigir ou desfazer/}) as HTMLInputElement).checked).toBe(false);
 await user.click(create);
 await screen.findByText('Permissão atualizada.');
 const calls=rpc.mock.calls.filter(([m])=>m==='set_integration_client_permissions');
 expect(calls).toHaveLength(1);expect(calls[0][1]).toMatchObject({p_client_id:key,p_create_categories:true,p_correct_entries:false});
});

it('mostra a validade de cada chave, inclusive as antigas sem prazo',async()=>{
 const base={default_account_name:'Conta corrente',can_read_movements:false,can_create_categories:false,can_correct_entries:false,created_at:'2026-12-06T12:00:00Z',last_used_at:null,revoked_at:null};
 const items=[{...base,id:key,label:'Nova',expires_at:'2999-01-01T12:00:00Z'},{...base,id:space,label:'Vencida',expires_at:'2020-01-01T12:00:00Z'},{...base,id:account,label:'Antiga',expires_at:null}];
 render(<MuseIntegration rpc={async()=>({version:1,space_id:space,items})} snapshot={snapshot}/>);
 const list=await screen.findByRole('list',{name:'Chaves do Muse'});
 for(const text of [/vale até/,/vencida desde/,/sem validade definida/])expect(within(list).getByText(text)).toBeTruthy();
});
