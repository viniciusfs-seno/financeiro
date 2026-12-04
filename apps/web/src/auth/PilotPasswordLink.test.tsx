import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {PilotPasswordLink} from './PilotPasswordLink';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

it('removes the token from the address and posts only after confirming a strong password', async () => {
  const token = 'a'.repeat(56), finish = vi.fn();
  const send = vi.fn(async () => new Response('{"ok":true}'));
  vi.stubGlobal('fetch', send);
  history.replaceState(null, '', '/primeiro-acesso#token=' + token);
  render(<MemoryRouter><PilotPasswordLink config={{url:'https://example.invalid',key:'public-test'}} finish={finish} /></MemoryRouter>);
  expect(location.hash).toBe('');
  expect(send).not.toHaveBeenCalled();
  const password = screen.getByLabelText('Nova senha');
  expect(screen.queryByLabelText('Confirme a senha')).toBeNull();
  fireEvent.click(screen.getByRole('button', {name:'Mostrar senha'}));
  expect(password).toHaveAttribute('type','text');
  fireEvent.click(screen.getByRole('button', {name:'Ocultar senha'}));
  expect(password).toHaveAttribute('type','password');
  const next = screen.getByRole('button', {name:'Continuar'});
  fireEvent.change(password, {target:{value:'Fraca!Luar123'}});
  expect(next).toBeDisabled();
  fireEvent.change(password, {target:{value:'Forte!Luar507'}});
  fireEvent.click(screen.getByRole('button', {name:'Mostrar senha'}));
  fireEvent.click(next);
  expect(screen.queryByLabelText('Nova senha')).toBeNull();
  const confirmation = screen.getByLabelText('Confirme a senha');
  const submit = screen.getByRole('button', {name:'Criar minha senha'});
  expect(confirmation).toHaveFocus();
  expect(confirmation).toHaveAttribute('type','password');
  expect(confirmation).toHaveAttribute('autocomplete','off');
  expect(confirmation).toHaveValue('');
  expect(submit).toBeDisabled();
  fireEvent.change(confirmation, {target:{value:'Forte!Luar508'}});
  expect(screen.getByText('As senhas precisam ser iguais.')).toBeVisible();
  expect(submit).toBeDisabled();
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name:'Editar a senha escolhida'}));
  expect(screen.getByLabelText('Nova senha')).toHaveValue('Forte!Luar507');
  fireEvent.click(screen.getByRole('button', {name:'Continuar'}));
  expect(screen.getByLabelText('Confirme a senha')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Confirme a senha'), {target:{value:'Forte!Luar507'}});
  fireEvent.click(screen.getByRole('button', {name:'Criar minha senha'}));
  await waitFor(() => expect(finish).toHaveBeenCalledTimes(1));
  expect(send).toHaveBeenCalledWith('https://example.invalid/functions/v1/pilot-password', expect.objectContaining({
    body:JSON.stringify({password:'Forte!Luar507',token}),cache:'no-store',
  }));
});

it('offers a new link when the server refuses a used or expired link', async () => {
  const finish=vi.fn();
  const send=vi.fn(async () => new Response(null,{status:400}));
  vi.stubGlobal('fetch',send);
  history.replaceState(null,'','/primeiro-acesso#token='+'a'.repeat(56));
  render(<MemoryRouter><PilotPasswordLink config={{url:'https://example.invalid',key:'public-test'}} finish={finish} /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Nova senha'),{target:{value:'Forte!Luar507'}});
  fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
  fireEvent.change(screen.getByLabelText('Confirme a senha'),{target:{value:'Forte!Luar507'}});
  fireEvent.click(screen.getByRole('button',{name:'Criar minha senha'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Peça um novo e-mail');
  expect(screen.queryByLabelText('Nova senha')).toBeNull();
  expect(screen.getByRole('link',{name:'Voltar para entrar'})).toBeVisible();
  expect(send).toHaveBeenCalledTimes(1);
  expect(finish).not.toHaveBeenCalled();
});
