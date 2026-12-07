import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import type { AccountSnapshot } from '../../auth/contracts';
import { PreferencesProvider } from '../../components/preferences';
import { defaultExperience } from '../experience/contracts';
import { Habits } from '../experience/Habits';
import { QuickEntry } from './QuickEntry';
import type { Rpc } from './contracts';

const space = '7245768e-157e-40a8-995a-34fae87b7ac3', first = '30000000-0000-4000-8000-000000000001', second = '30000000-0000-4000-8000-000000000002';
const snapshot: AccountSnapshot = { space_id: space, space_name: 'Espaço fictício', timezone: 'UTC', as_of: '2026-12-02', total_balance_minor: '0', opening: null,
  accounts: [{ id: first, name: 'Carteira', currency: 'BRL', balance_minor: '0', archived_at: null }, { id: second, name: 'Banco', currency: 'BRL', balance_minor: '0', archived_at: null }] };
const line = (id: string, account: string, amount: string) => ({ id, account_id: account, account_name: 'Banco', account_kind: 'asset', archived_at: null, amount_minor: amount });

it('lançamento rápido: vírgula automática, conta do último lançamento e revisão com os campos', async () => {
  const rpc = vi.fn<Rpc>(async method => {
    if (method === 'list_personal_categories') return { version: 1, space_id: space, items: [{ id: '20000000-0000-4000-8000-000000000001', space_id: space, kind: 'expense', name: 'Mercado', archived_at: null, icon: '🛒' }], next_cursor: null };
    if (method === 'list_personal_movements') return { version: 1, space_id: space, next_cursor: null, from: '2026-09-03', to: '2026-12-02', as_of: '2026-12-02', timezone: 'UTC', items: [{ origin: 'manual', corrections: [], line_id: '70000000-0000-4000-8000-000000000001', id: '40000000-0000-4000-8000-000000000001', space_id: space, kind: 'expense',
      effective_on: '2026-12-01', description: 'Anterior', created_at: '2026-12-01T10:00:00Z', created_by: '50000000-0000-4000-8000-000000000001', amount_minor: '100',
      lines: [line('70000000-0000-4000-8000-000000000001', second, '-100'), line('70000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', '100')], classifiable: true, category_id: null, category_name: null, category_archived_at: null, revision: '1', corrected: false }] };
    throw new Error('Unexpected RPC ' + method);
  });
  const review = vi.fn(), user = userEvent.setup();
  render(<MemoryRouter><PreferencesProvider><QuickEntry rpc={rpc} snapshot={snapshot} review={review} /></PreferencesProvider></MemoryRouter>);
  await user.type(screen.getByLabelText('Valor (R$)'), '4510');
  expect(screen.getByLabelText('Valor (R$)')).toHaveValue('45,10');
  await screen.findByRole('option', { name: '🛒 Mercado' });
  await user.selectOptions(screen.getByLabelText('Categoria'), '🛒 Mercado');
  await user.type(screen.getByLabelText('Descrição'), 'Feira');
  await user.click(screen.getByRole('button', { name: 'Revisar e salvar' }));
  expect(review).toHaveBeenCalledWith({ p_kind: 'expense', p_account_id: second, p_destination_account_id: null, p_amount_minor: '4510',
    p_effective_on: '2026-12-02', p_description: 'Feira', p_category_id: '20000000-0000-4000-8000-000000000001' });
});

it('hábitos aparecem só com o apoio visual ligado e somem ao ocultar valores', async () => {
  const habits = { version: 1, today: '2026-12-03', streak_days: 3, registered_today: false,
    last_month: { from: '2026-11-01', to: '2026-11-30', movements: 4, income_minor: '500000', expense_minor: '39000', top_expenses: [{ category: 'Mercado', amount_minor: '20000' }] },
    first_steps: { custom_category: true, movement: true, payable: false, muse: false } };
  const rpc = vi.fn<Rpc>(async () => habits);
  const off = render(<MemoryRouter><PreferencesProvider initial={{ ...defaultExperience, motivation: false }}><Habits rpc={rpc} space={space} /></PreferencesProvider></MemoryRouter>);
  expect(rpc).not.toHaveBeenCalled(); off.unmount();
  const on = render(<MemoryRouter><PreferencesProvider initial={{ ...defaultExperience, motivation: true }}><Habits rpc={rpc} space={space} /></PreferencesProvider></MemoryRouter>);
  expect(await screen.findByText('3 dias seguidos')).toBeVisible();
  expect(screen.getByText(/Registre algo hoje para continuar/)).toBeVisible();
  expect(screen.getByText('Mês passado registrado ✓')).toBeVisible();
  expect(screen.getByText('Primeiros passos · 3 de 5')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Conectar o Muse no WhatsApp' })).toBeVisible();
  on.unmount();
  render(<MemoryRouter><PreferencesProvider initial={{ ...defaultExperience, motivation: true, discreet: true }}><Habits rpc={rpc} space={space} /></PreferencesProvider></MemoryRouter>);
  expect(screen.queryByText('Seu ritmo')).not.toBeInTheDocument();
});
