import {render,screen,within,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,expect,it,vi} from 'vitest';
import {PreferencesProvider} from '../../components/preferences';
import {Imports} from './Imports';
import type {AccountSnapshot} from '../../auth/contracts';
import type {Params,Rpc} from '../ledger/contracts';
import type {Statement} from '../../../../../packages/domain/src/imports.ts';

const space='10000000-0000-4000-8000-000000000001',account='10000000-0000-4000-8000-000000000002';
const snapshot:AccountSnapshot={space_id:space,space_name:'Fictício',timezone:'America/Adak',as_of:'2099-01-01',total_balance_minor:'100000',opening:null,accounts:[{id:account,name:'Conta fictícia',currency:'BRL',balance_minor:'100000',archived_at:null}]};
const statement:Statement={parser:'s3:1:csv',source:null,currency:'BRL',rows:[
 {ordinal:2,date:'2020-01-02',amount:-1000n,description:'Histórica fictícia',externalId:null,problem:null},
 {ordinal:3,date:'2020-01-03',amount:-9900n,description:'Outra fictícia',externalId:'FUTURO-FICTICIO',problem:null},
]};
const preview={version:1,space_id:space,candidates:[],identities:[],previous:[]};
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
async function start(value=statement,inspect?:(data:Params)=>unknown,sourceDigest:string|null=null,live=false){
 const user=userEvent.setup();
 class WorkerFixture{
  onmessage:((event:unknown)=>void)|null=null;onerror=null;terminate=vi.fn();
  postMessage(){this.onmessage?.({data:{ok:true,statement:value,fileDigest:'a'.repeat(64),sourceDigest}});}
 }
 vi.stubGlobal('Worker',WorkerFixture);
 const rpc=vi.fn<Rpc>(async(method,params)=>method==='preview_personal_import'?inspect?inspect(params.p_data as Params):preview:{version:1,space_id:space,items:[],next_cursor:null});
 render(<MemoryRouter><PreferencesProvider><Imports rpc={rpc} snapshot={snapshot} afterWrite={vi.fn()} live={live} /></PreferencesProvider></MemoryRouter>);
 const file=new File(['Fictício'],'ficticio.csv',{type:'text/csv'});Object.defineProperty(file,'arrayBuffer',{value:async()=>new ArrayBuffer(8)});
 await user.upload(screen.getByLabelText(live?'Arquivo do extrato':'Arquivo fictício'),file);await user.click(screen.getByRole('button',{name:'Interpretar arquivo'}));
 await screen.findByLabelText('Decisão da linha 2');return {user,rpc};
}
async function consult(user:ReturnType<typeof userEvent.setup>){await user.click(screen.getByRole('button',{name:'Consultar correspondências'}));await waitFor(()=>expect(screen.queryByText('Processando…')).not.toBeInTheDocument());}

it('explica a prévia no piloto e consulta correspondências sem gravar importações',async()=>{
 const {user,rpc}=await start(statement,undefined,null,true);
 expect(screen.getByText(/A prévia não grava movimentações nem altera o saldo/)).toBeVisible();
 expect(screen.queryByLabelText('Arquivo fictício')).not.toBeInTheDocument();
 await consult(user);
 expect(rpc.mock.calls.some(([method])=>method==='preview_personal_import')).toBe(true);
 expect(rpc.mock.calls.some(([method])=>method==='confirm_personal_import')).toBe(false);
});

it('claim ativo corrigido oferece só descendente explícito; cadeia alterada invalida a escolha',async()=>{
 const original='10000000-0000-4000-8000-000000000010',target='10000000-0000-4000-8000-000000000011';let available=true;
 const value:Statement={...statement,rows:[{...statement.rows[0],externalId:'FITID-FICTICIO'}]};
 const candidate={entry_id:target,line_id:'10000000-0000-4000-8000-000000000012',date:'2020-01-02',amount_minor:'-1000',kind:'expense',description:'Substituto fictício',claimed:false};
 const {user,rpc}=await start(value,()=>({...preview,candidates:available?[candidate]:[],identities:[{external_id:'FITID-FICTICIO',entry_id:original,corrected:true,effective_entry_ids:available?[target]:[]}]}),'b'.repeat(64));
 await consult(user);expect(screen.getByText(/registro anteriormente observado foi corrigido/)).toBeInTheDocument();
 const choice=screen.getByLabelText('Decisão da linha 2');expect(within(choice).queryByRole('option',{name:'Criar despesa'})).not.toBeInTheDocument();expect(within(choice).queryByRole('option',{name:'Já observado'})).not.toBeInTheDocument();
 await user.selectOptions(choice,'link');const entries=screen.getByLabelText('Registro existente da linha 2');expect(within(entries).queryByRole('option',{name:original})).not.toBeInTheDocument();await user.selectOptions(entries,target);
 available=false;await consult(user);expect(screen.getByText(/Não há substituto efetivo compatível/)).toBeInTheDocument();await user.click(screen.getByRole('button',{name:'Revisar confirmação'}));
 expect(screen.getByRole('alert')).toHaveTextContent('A cadeia foi corrigida');expect(rpc.mock.calls.some(([name])=>name==='confirm_personal_import')).toBe(false);
 available=true;await consult(user);await user.selectOptions(screen.getByLabelText('Registro existente da linha 2'),target);await user.click(screen.getByRole('button',{name:'Revisar confirmação'}));expect(screen.getByRole('button',{name:'Confirmar importação'})).toBeInTheDocument();
});

it('datas futuras usam somente o dia do servidor; exclusão mínima, decisões preservadas e nova consulta após virada',async()=>{
 let today='2020-01-02';
 const {user,rpc}=await start(statement,data=>{
  const future=(data.rows as Params[]).filter(r=>r.decision!=='exclude'&&String(r.date)>today);
  if(future.length)throw {details:'INVALID_INPUT',hint:JSON.stringify({version:1,code:'IMPORT_FUTURE_ROWS',space_id:space,account_id:account,timezone:'Pacific/Kiritimati',as_of:today,ordinals:future.map(r=>r.ordinal)})};
  return preview;
 });
 vi.spyOn(Date,'now').mockReturnValue(Date.parse('2099-01-01T00:00:00Z'));
 await user.selectOptions(screen.getByLabelText('Decisão da linha 2'),'expense');await consult(user);
 const problem=await screen.findByText(/Data futura no fuso financeiro/);expect(problem).toHaveTextContent('Pacific/Kiritimati');expect(problem).toHaveTextContent('2020-01-02');
 const choice=screen.getByLabelText('Decisão da linha 3');expect(within(choice).queryByRole('option',{name:'Criar despesa'})).not.toBeInTheDocument();
 await user.selectOptions(choice,'exclude');await user.type(screen.getByLabelText('Motivo da linha 3'),'Excluir previsão');await consult(user);
 const payload=rpc.mock.calls.filter(([method])=>method==='preview_personal_import').at(-1)![1].p_data as Params;
 expect((payload.rows as Params[])[1]).toEqual({ordinal:3,decision:'exclude',reason:'Excluir previsão'});
 expect(screen.getByLabelText('Decisão da linha 2')).toHaveValue('expense');
 // Re-review the row explicitly; a fresh RPC, not the browser clock or old snapshot, admits it.
 await user.selectOptions(choice,'review');today='2020-01-03';await consult(user);
 expect(screen.queryByText(/Data futura no fuso financeiro/)).not.toBeInTheDocument();
 expect(within(screen.getByLabelText('Decisão da linha 3')).getByRole('option',{name:'Criar despesa'})).toBeInTheDocument();
});

it('resumo distingue bruto interpretado de novas receitas/despesas; exclusões, ignorados e vínculos não criam totais',async()=>{
 const {user}=await start({...statement,rows:[statement.rows[0],{...statement.rows[1],problem:'Linha inválida fictícia'}]});
 await user.selectOptions(screen.getByLabelText('Decisão da linha 2'),'expense');await user.selectOptions(screen.getByLabelText('Decisão da linha 3'),'exclude');
 expect(screen.getByRole('region',{name:'Movimentação bruta interpretada'})).toHaveTextContent('109,00');
 const selected=screen.getByRole('region',{name:'Novas receitas e despesas selecionadas'});expect(selected).toHaveTextContent('10,00');expect(selected).not.toHaveTextContent('109,00');
 for(const decision of ['ignore','link','duplicate','review']){
  await user.selectOptions(screen.getByLabelText('Decisão da linha 2'),decision);expect(selected).toHaveTextContent('0,00');expect(selected).not.toHaveTextContent('10,00');
 }
});

it('fuso alterado entre prévia e confirmação invalida a revisão sem afirmar sucesso ou perder as outras decisões',async()=>{
 const {user,rpc}=await start();
 for(const ordinal of [2,3])await user.selectOptions(screen.getByLabelText(`Decisão da linha ${ordinal}`),'expense');
 await consult(user);await user.click(screen.getByRole('button',{name:'Revisar confirmação'}));
 rpc.mockImplementation(async method=>{
  if(method==='confirm_personal_import')throw {details:'INVALID_INPUT',hint:JSON.stringify({version:1,code:'IMPORT_FUTURE_ROWS',space_id:space,account_id:account,timezone:'Etc/GMT+12',as_of:'2020-01-02',ordinals:[3]})};
  return preview;
 });
 await user.click(screen.getByRole('button',{name:'Confirmar importação'}));
 expect(screen.queryByRole('heading',{name:'Importação confirmada'})).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'Confirmar importação'})).not.toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Revisar confirmação'})).toBeDisabled();
 expect(screen.getByLabelText('Decisão da linha 2')).toHaveValue('expense');expect(screen.getByLabelText('Decisão da linha 3')).toHaveValue('review');
 expect(within(screen.getByLabelText('Decisão da linha 3')).queryByRole('option',{name:'Criar despesa'})).not.toBeInTheDocument();
});

it('consulta indisponível após resposta de confirmação perdida preserva o pedido integral para replay',async()=>{
 const {user,rpc}=await start();
 for(const ordinal of [2,3])await user.selectOptions(screen.getByLabelText(`Decisão da linha ${ordinal}`),'expense');
 await consult(user);await user.click(screen.getByRole('button',{name:'Revisar confirmação'}));
 rpc.mockImplementation(async()=>{throw new Error('Rede sintética indisponível');});
 await user.click(screen.getByRole('button',{name:'Confirmar importação'}));
 const sent=rpc.mock.calls.filter(([method])=>method==='confirm_personal_import')[0][1];
 await consult(user);await user.click(screen.getByRole('button',{name:'Confirmar importação'}));
 const retried=rpc.mock.calls.filter(([method])=>method==='confirm_personal_import');expect(retried).toHaveLength(2);expect(retried[1][1]).toEqual(sent);
 expect(screen.queryByRole('heading',{name:'Importação confirmada'})).not.toBeInTheDocument();
});

it('prévia mantida não autoriza confirmar uma excluída devolvida a review; outras decisões são preservadas',async()=>{
 const {user,rpc}=await start({...statement,rows:[statement.rows[0],{...statement.rows[1],problem:'Linha inválida fictícia'}]});
 await user.selectOptions(screen.getByLabelText('Decisão da linha 2'),'expense');await user.selectOptions(screen.getByLabelText('Decisão da linha 3'),'exclude');await user.type(screen.getByLabelText('Motivo da linha 3'),'Excluir fictício');await consult(user);
 await user.selectOptions(screen.getByLabelText('Decisão da linha 3'),'review');await user.click(screen.getByRole('button',{name:'Revisar confirmação'}));
 expect(screen.getByText('Resolva todas as linhas e informe o motivo para ignorar ou excluir.')).toBeVisible();expect(screen.queryByRole('button',{name:'Confirmar importação'})).not.toBeInTheDocument();
 expect(screen.getByLabelText('Decisão da linha 2')).toHaveValue('expense');expect(rpc.mock.calls.some(([method])=>method==='confirm_personal_import')).toBe(false);
});
