import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import type { AccountSnapshot } from '../../auth/contracts';
import { PreferencesProvider } from '../../components/preferences';
import { NewMovement } from './NewMovement';
import type { Rpc } from './contracts';

const space = '7245768e-157e-40a8-995a-34fae87b7ac3', account = '30000000-0000-4000-8000-000000000001';
const snapshot: AccountSnapshot = { space_id: space, space_name: 'Espaço fictício', timezone: 'UTC', as_of: '2026-12-02',
  accounts: [{ id: account, name: 'Conta fictícia', currency: 'BRL', balance_minor: '0', archived_at: null }], total_balance_minor: '0', opening: null };

it('pede confirmação antes de registrar um lançamento parecido com outro da mesma conta', async () => {
  const rpc = vi.fn<Rpc>(async (method, params) => {
    if (method === 'list_personal_categories') return { version: 1, space_id: space, items: [], next_cursor: null };
    if (method === 'find_similar_personal_movements') return { version: 1, items: [{ id: '40000000-0000-4000-8000-000000000001',
      effective_on: '2026-12-01', description: 'Mercado fictício', amount_minor: '4510', category_name: null, created_at: '2026-12-01T10:00:00Z' }] };
    if (method === 'post_personal_movement') return { version: 1, space_id: space, operation: 'movement_post', request_id: params.p_request_id,
      category_id: null, account_id: null, entry_id: '40000000-0000-4000-8000-000000000002', classification_id: '40000000-0000-4000-8000-000000000003', revision: '1', replayed: false };
    throw new Error('Unexpected RPC ' + method);
  });
  const user = userEvent.setup();
  render(<MemoryRouter><PreferencesProvider><NewMovement rpc={rpc} snapshot={snapshot} after={async () => undefined} close={() => undefined} signOut={() => undefined} /></PreferencesProvider></MemoryRouter>);
  await user.type(screen.getByLabelText('Valor (R$)'), '45,10');
  await user.selectOptions(screen.getByLabelText('Conta'), account);
  await user.click(screen.getByRole('button', { name: 'Revisar lançamento' }));
  expect(await screen.findByText('Parece repetido.')).toBeVisible();
  expect(rpc).toHaveBeenCalledWith('find_similar_personal_movements', { p_kind: 'expense', p_account_id: account, p_amount_minor: '4510', p_effective_on: '2026-12-02' }, expect.anything());
  const confirm = screen.getByRole('button', { name: 'Confirmar registro' });
  expect(confirm).toBeDisabled();
  await user.click(screen.getByRole('checkbox', { name: 'É outro lançamento, quero registrar mesmo assim' }));
  expect(confirm).toBeEnabled();
  await user.click(confirm);
  await screen.findByText('O Financeiro confirmou a gravação.');
  expect(rpc.mock.calls.filter(([m]) => m === 'post_personal_movement')).toHaveLength(1);
});
