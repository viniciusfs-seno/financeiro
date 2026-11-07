import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { PreferencesProvider } from '../../components/preferences';
import type { AccountSnapshot } from '../../auth/contracts';
import { NewAccount } from './NewAccount';
import { AccountConflictError, AccountInputError } from './contracts';
import {hasProtectedOperation} from '../../pwa/protection';

const snapshot: AccountSnapshot = { space_id: 'space', space_name: 'Espaço fictício', timezone: 'UTC', as_of: '2020-01-01', accounts: [], total_balance_minor: '0', opening: null };
const result = { account_id: 'account', entry_id: null };
const updated: AccountSnapshot = { ...snapshot, accounts: [{ id: 'account', name: 'Nova fictícia', currency: 'BRL', balance_minor: '0', archived_at: null }] };
function setup(submit = vi.fn().mockResolvedValue(result), refresh = vi.fn().mockResolvedValue(updated)) {
  const close = vi.fn(), signOut = vi.fn(),checkAccounts=vi.fn();
  const view=render(<PreferencesProvider><NewAccount snapshot={snapshot} submit={submit} refresh={refresh} close={close} signOut={signOut} restoreFocus={() => undefined} checkAccounts={checkAccounts} /></PreferencesProvider>);
  return { view,submit, refresh, close, signOut, checkAccounts,user: userEvent.setup() };
}
async function review(user: ReturnType<typeof userEvent.setup>, amount = '0,00') {
  await user.type(screen.getByLabelText('Nome da conta'), 'Nova fictícia');
  await user.clear(screen.getByLabelText('Saldo inicial (R$)')); await user.type(screen.getByLabelText('Saldo inicial (R$)'), amount);
  await user.click(screen.getByRole('button', { name: 'Revisar conta' }));
}
it('cancelar antes do envio não escreve e valor inválido associa erro ao campo', async () => {
  const { user, close, submit } = setup();
  expect(screen.getByLabelText('Data de abertura')).toHaveValue(snapshot.as_of);
  expect(screen.getByLabelText('Data de abertura')).toHaveAttribute('max', snapshot.as_of);
  await review(user, '-1,00');
  await waitFor(() => expect(screen.getByLabelText('Saldo inicial (R$)')).toHaveFocus());
  expect(screen.getByLabelText('Saldo inicial (R$)')).toHaveAttribute('aria-invalid', 'true');
  await user.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(close).toHaveBeenCalledOnce(); expect(submit).not.toHaveBeenCalled();
});
it('uma resposta incerta mantém o mesmo pedido e impede revisão com novo UUID', async () => {
  const { user, submit } = setup(vi.fn().mockRejectedValue(new Error('Rede')));
  await review(user, '1.234,56');
  await user.click(screen.getByRole('button', { name: 'Criar conta manual' }));
  expect(screen.getByRole('button', { name: /Voltar e revisar/ })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Verificar e tentar novamente' }));
  expect(submit).toHaveBeenCalledTimes(2);expect(submit.mock.calls[0]![0]).toEqual(submit.mock.calls[1]![0]);
  expect(submit.mock.calls[0]![0].p_opening_amount_minor).toBe('123456');
});
it('conflito explícito bloqueia reenvio e nova revisão, conservando saída para conferir contas', async () => {
  const { user, submit } = setup(vi.fn().mockRejectedValue(new AccountConflictError()));
  await review(user);await user.click(screen.getByRole('button', { name: 'Criar conta manual' }));
  expect(screen.getByRole('alert')).toHaveTextContent('outros dados');
  expect(screen.queryByRole('button', { name: 'Verificar e tentar novamente' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Voltar e revisar/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Fechar e conferir contas' })).toBeEnabled();
  expect(submit).toHaveBeenCalledOnce();
});
it('privacidade mascara o campo e a revisão sem alterar os centavos do pedido', async () => {
  const { user, submit } = setup();
  await user.click(screen.getByRole('button', { name: 'Ocultar valores' }));
  expect(screen.getByLabelText('Saldo inicial (R$)')).toHaveAttribute('type', 'password');
  await review(user, '1.234,56');expect(screen.queryByText('R$ 1.234,56')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Criar conta manual' }));
  expect(submit.mock.calls[0]![0].p_opening_amount_minor).toBe('123456');
});
it('rejeição definitiva permite revisar; sucesso com falha de leitura não escreve de novo', async () => {
  const { user, submit, refresh } = setup(vi.fn().mockRejectedValueOnce(new AccountInputError()).mockResolvedValue(result),
    vi.fn().mockRejectedValueOnce(new Error('Leitura')).mockResolvedValue(updated));
  await review(user);await user.click(screen.getByRole('button', { name: 'Criar conta manual' }));
  await user.click(screen.getByRole('button', { name: /Voltar e revisar/ }));
  await user.click(screen.getByRole('button', { name: 'Revisar conta' }));
  await user.click(screen.getByRole('button', { name: 'Criar conta manual' }));
  expect(screen.getByRole('heading', { name: 'Sua conta está criada.' })).toBeVisible();
  expect(screen.getByRole('alert')).toHaveTextContent('Sua conta foi criada');
  await user.click(screen.getByRole('button', { name: 'Atualizar contas' }));
  expect(refresh).toHaveBeenCalledTimes(2);expect(submit).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('status')).toHaveTextContent('saldos atualizados');
});
it('fechar conflito consulta contas sem desmontar a sessão; falha preserva pedido e retry não escreve',async()=>{
 let release!:(value:AccountSnapshot)=>void;
 const refresh=vi.fn().mockRejectedValueOnce(Error('Leitura indisponível')).mockImplementationOnce(()=>new Promise<AccountSnapshot>(resolve=>{release=resolve;}));
 const {user,submit,checkAccounts}=setup(vi.fn().mockRejectedValue(new AccountConflictError()),refresh);
 await review(user);await user.click(screen.getByRole('button',{name:'Criar conta manual'}));
 await user.click(screen.getByRole('button',{name:'Fechar e conferir contas'}));
 expect(refresh).toHaveBeenCalledTimes(1);expect(checkAccounts).not.toHaveBeenCalled();expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível consultar as contas atuais');expect(screen.getByRole('button',{name:/Voltar e revisar/})).toBeDisabled();
 await user.click(screen.getByRole('button',{name:'Fechar e conferir contas'}));
 expect(checkAccounts).not.toHaveBeenCalled();expect(screen.getByRole('button',{name:'Fechar e conferir contas'})).toBeDisabled();
 release(updated);await waitFor(()=>expect(checkAccounts).toHaveBeenCalledTimes(1));expect(submit).toHaveBeenCalledTimes(1);expect(refresh).toHaveBeenCalledTimes(2);
});
it('leitura tardia após desmontar A não navega B nem mantém proteção antiga',async()=>{
 let release!:(value:AccountSnapshot)=>void;
 const refresh=vi.fn(()=>new Promise<AccountSnapshot>(resolve=>{release=resolve;}));
 const a=setup(vi.fn().mockRejectedValue(new AccountConflictError()),refresh);
 await review(a.user);await a.user.click(screen.getByRole('button',{name:'Criar conta manual'}));await a.user.click(screen.getByRole('button',{name:'Fechar e conferir contas'}));expect(hasProtectedOperation()).toBe(true);
 a.view.unmount();expect(hasProtectedOperation()).toBe(false);
 const b=setup();await act(async()=>{release(updated);});
 expect(a.checkAccounts).not.toHaveBeenCalled();expect(a.submit).toHaveBeenCalledTimes(1);expect(b.submit).not.toHaveBeenCalled();expect(b.checkAccounts).not.toHaveBeenCalled();expect(screen.getByRole('heading',{name:'Adicionar conta manual'})).toBeVisible();expect(screen.getByLabelText('Nome da conta')).toHaveValue('');expect(hasProtectedOperation()).toBe(false);
});
