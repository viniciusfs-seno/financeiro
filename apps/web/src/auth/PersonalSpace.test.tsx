import { useEffect } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { PreferencesProvider } from '../components/preferences';
import { PersonalSpace } from './PersonalSpace';
import type { AccountSnapshot } from './contracts';

// A first field interaction after paint must not be overwritten by route focus.
function FirstInteraction(){
 useEffect(()=>{document.getElementById('first-field')?.focus();},[]);
 return <label>Primeiro campo<input id="first-field" /></label>;
}
vi.mock('../features/imports/Imports',()=>({Imports:FirstInteraction}));
vi.mock('../features/imports/Rules',()=>({ImportRules:FirstInteraction}));
const snapshot:AccountSnapshot={space_id:'space',space_name:'Espaço fictício',timezone:'UTC',as_of:'2020-01-02',accounts:[],total_balance_minor:'0',opening:null};
for(const destination of ['/app/importacoes','/app/ajustes/regras'])it(`foco da navegação não rouba a primeira interação em ${destination}`,async()=>{
 const user=userEvent.setup();
 function Navigation(){const navigate=useNavigate();return <button onClick={()=>navigate(destination)}>Abrir formulário</button>;}
 render(<MemoryRouter initialEntries={['/app/contas']}><PreferencesProvider><Navigation /><PersonalSpace rpc={vi.fn()} snapshot={snapshot}
  signOut={vi.fn()} refresh={vi.fn()} submitAccount={vi.fn()} refreshAccounts={vi.fn()} /></PreferencesProvider></MemoryRouter>);
 await user.click(screen.getByRole('button',{name:'Abrir formulário'}));
 const field=screen.getByRole('textbox',{name:'Primeiro campo'});expect(field).toHaveFocus();
 await user.keyboard('Valor fictício');expect(field).toHaveValue('Valor fictício');
});

it('fecha Mais áreas ao mudar de rota e mantém o foco no novo título', async () => {
 const user = userEvent.setup();
 render(<MemoryRouter initialEntries={['/app/contas']}><PreferencesProvider><PersonalSpace
   rpc={vi.fn().mockRejectedValue(new Error('Resposta sintética indisponível'))} snapshot={snapshot}
   signOut={vi.fn()} refresh={vi.fn()} submitAccount={vi.fn()} refreshAccounts={vi.fn()} />
 </PreferencesProvider></MemoryRouter>);
 const mobile = within(screen.getByRole('navigation', { name: 'Navegação no celular' }));
 const toggle = mobile.getByText('Mais áreas');
 await user.click(toggle);
 expect(mobile.getByRole('link', { name: 'Contas' })).toHaveAttribute('aria-current', 'page');
 await user.click(mobile.getByRole('link', { name: 'Panorama' }));
 expect(toggle.closest('details')).not.toHaveAttribute('open');
 expect(screen.getByRole('heading', { name: 'Panorama', level: 1 })).toHaveFocus();
 await waitFor(() => expect(screen.getByText('Não foi possível consultar o período.')).toBeVisible());
});
