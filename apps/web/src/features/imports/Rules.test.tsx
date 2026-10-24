import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import {describe,it,expect,vi} from 'vitest';
import {ImportRules} from './Rules';
import type {Rpc} from '../ledger/contracts';

const space='10000000-0000-4000-8000-000000000001',cat='10000000-0000-4000-8000-000000000002';
describe('S3 regras pessoais',()=>{
 it('exige revisão antes de gravar e mantém pedido estável após resposta perdida',async()=>{
  const calls:unknown[]=[];let lost=true;
  const rpc:Rpc=vi.fn(async(method,params)=>{
   if(method==='list_personal_categories')return {version:1,space_id:space,items:[{id:cat,space_id:space,kind:'expense',name:'Academia',archived_at:null}],next_cursor:null};
   if(!params.p_data)return {version:1,space_id:space,items:[]};
   calls.push(params);if(lost){lost=false;throw new Error('Resposta perdida');}
   return {version:1,space_id:space,id:params.p_rule_id,revision:'1',replayed:true};
  });
  render(<ImportRules rpc={rpc} space={space}/>);
  await screen.findByRole('option',{name:'Academia'});fireEvent.change(screen.getByLabelText('Texto da regra'),{target:{value:'MP *ACADEMIA'}});fireEvent.change(screen.getByLabelText('Categoria sugerida'),{target:{value:cat}});
  fireEvent.click(screen.getByRole('button',{name:'Revisar regra'}));expect(calls).toHaveLength(0);
  fireEvent.click(screen.getByRole('button',{name:'Confirmar regra'}));await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button',{name:'Confirmar regra'}));await waitFor(()=>expect(calls).toHaveLength(2));expect(calls[0]).toEqual(calls[1]);
 });
});
