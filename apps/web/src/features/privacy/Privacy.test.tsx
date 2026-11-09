import {render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
import {Privacy} from './Privacy';
import type {Rpc} from '../ledger/contracts';
const actor='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',space='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const body=()=>({format:'financeiro-personal-export',version:2,complete:true,actor_id:actor,identity:{id:actor},scope_ids:[space],
 json_document_encoding:'postgres-json-text',dataset_schema:{'public.accounts':{id:{postgres_type:'uuid',encoding:'native-json'},name:{postgres_type:'text',encoding:'native-json'}}},
 captured_at:'2030-01-01T00:00:00Z',currency:'BRL',money_encoding:'integer-centavo-string',rows:1,datasets:{'public.accounts':[{id:space,name:'Fictícia'}]}});
function api(){return vi.fn<Rpc>(async(method,p)=>method==='request_personal_privacy_package'?
 {version:1,request_id:p.p_request_id,status:p.p_kind==='export'?'ready':'simulated',replayed:false,destructive_execution_enabled:false}:
 {version:1,request_id:p.p_request_id,package:body()});}
beforeEach(()=>{
 vi.stubGlobal('crypto',webcrypto);
 vi.stubGlobal('URL',class extends URL {static createObjectURL=vi.fn(()=>'blob:private-test');static revokeObjectURL=vi.fn();});
});
afterEach(()=>{vi.unstubAllGlobals();});
it('reautentica antes de solicitar pacote, sem enviar senha à RPC ou escrever dinheiro',async()=>{
 const rpc=api(),reauthenticate=vi.fn(async()=>{}),user=userEvent.setup();render(<Privacy rpc={rpc} access={{user:actor,reauthenticate}} space={space}/>);
 await user.type(screen.getByLabelText('Senha local para reautenticar'),'senha-ficticia');await user.click(screen.getByRole('button',{name:'Preparar exportação privada'}));
 await screen.findByRole('link',{name:'Baixar pacote verificado'});
 expect(reauthenticate).toHaveBeenCalledWith('senha-ficticia');expect(rpc.mock.calls.map(c=>c[0])).toEqual(['request_personal_privacy_package','get_personal_privacy_package']);
 expect(JSON.stringify(rpc.mock.calls)).not.toContain('senha-ficticia');expect(screen.getByLabelText('Senha local para reautenticar')).toHaveValue('');
});
it('preserva UUID e payload original após perda de resposta; erro posterior não descarta incerteza',async()=>{
 const rpc=api();rpc.mockRejectedValueOnce(Error('transport')).mockRejectedValueOnce({code:'42501'});
 const user=userEvent.setup();render(<Privacy rpc={rpc} access={{user:actor,reauthenticate:async()=>{}}} space={space}/>);
 for(let i=0;i<2;i++){
  await user.type(screen.getByLabelText('Senha local para reautenticar'),'ficticia');await user.click(screen.getByRole('button',{name:i?'Recuperar protocolo original':'Preparar exportação privada'}));
  await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('Resultado desconhecido'));
 }
 expect(rpc.mock.calls[0][1]).toEqual(rpc.mock.calls[1][1]);expect(screen.getByLabelText('Escopo')).toBeDisabled();
});
it('não baixa pacote de outra identidade nem mostra sucesso falso',async()=>{
 const rpc=api();rpc.mockImplementation(async(method,p)=>method==='request_personal_privacy_package'?
 {version:1,request_id:p.p_request_id,status:'ready',replayed:false,destructive_execution_enabled:false}:
 {version:1,request_id:p.p_request_id,package:{...body(),actor_id:'outro'}});
 const user=userEvent.setup();render(<Privacy rpc={rpc} access={{user:actor,reauthenticate:async()=>{}}} space={space}/>);
 await user.type(screen.getByLabelText('Senha local para reautenticar'),'ficticia');await user.click(screen.getByRole('button',{name:'Preparar exportação privada'}));
 await screen.findByRole('alert');expect(screen.queryByRole('link',{name:'Baixar pacote verificado'})).toBeNull();
});
it('reautenticação recusada não envia solicitação',async()=>{
 const rpc=api(),user=userEvent.setup();render(<Privacy rpc={rpc} access={{user:actor,reauthenticate:async()=>{throw Error('denied');}}} space={space}/>);
 await user.type(screen.getByLabelText('Senha local para reautenticar'),'ficticia');await user.click(screen.getByRole('button',{name:'Preparar exportação privada'}));
 await screen.findByRole('alert');expect(rpc).not.toHaveBeenCalled();
});
it('protocolo confirmado com arquivo expirado ou revogado não aprisiona a proteção de pedidos incertos',async()=>{
 const rpc=api();rpc.mockImplementation(async(method,p)=>{
  if(method==='request_personal_privacy_package')return {version:1,request_id:p.p_request_id,status:'ready',replayed:false,destructive_execution_enabled:false};
  throw {code:'42501',message:'PRIVACY_PACKAGE_UNAVAILABLE'};
 });
 const user=userEvent.setup();render(<Privacy rpc={rpc} access={{user:actor,reauthenticate:async()=>{}}} space={space}/>);
 await user.type(screen.getByLabelText('Senha local para reautenticar'),'ficticia');await user.click(screen.getByRole('button',{name:'Preparar exportação privada'}));
 await screen.findByRole('alert');
 await waitFor(()=>expect(screen.getByLabelText('Escopo')).not.toBeDisabled());
 expect(screen.getByText(/Protocolo:/)).toBeVisible();expect(rpc).toHaveBeenCalledTimes(2);
 expect(screen.getByRole('button',{name:'Preparar exportação privada'})).toBeVisible();
 expect(screen.queryByRole('link',{name:'Baixar pacote verificado'})).toBeNull();
});
it('formato legado preserva protocolo e exige nova escolha sem recaptura automática',async()=>{
 const rpc=api();rpc.mockImplementation(async(method,p)=>{
  if(method==='request_personal_privacy_package')return {version:1,request_id:p.p_request_id,status:'ready',replayed:true,destructive_execution_enabled:false};
  throw {code:'55000',message:'PRIVACY_PACKAGE_LEGACY_FORMAT'};
 });
 const user=userEvent.setup();render(<Privacy rpc={rpc} access={{user:actor,reauthenticate:async()=>{}}} space={space}/>);
 await user.type(screen.getByLabelText('Senha local para reautenticar'),'ficticia');await user.click(screen.getByRole('button',{name:'Preparar exportação privada'}));
 await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('Protocolo legado preservado'));
 expect(screen.getByLabelText('Escopo')).not.toBeDisabled();expect(rpc).toHaveBeenCalledTimes(2);expect(screen.getByText(/Protocolo:/)).toBeVisible();
});
