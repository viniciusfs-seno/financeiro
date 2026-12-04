import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import type { AccountSnapshot } from '../../auth/contracts';
import { PreferencesProvider } from '../../components/preferences';
import { Dashboard } from './Dashboard';

it('mantém o resumo consultado quando as datas estão invertidas e aplica um dia válido', async () => {
  const snapshot: AccountSnapshot = {
    space_id: '7245768e-157e-40a8-995a-34fae87b7ac3', space_name: 'Espaço fictício', timezone: 'UTC',
    as_of: '2026-12-02', accounts: [], total_balance_minor: '0', opening: null,
  };
  const rpc = vi.fn(async (_method: string, params: Record<string, unknown>) => ({
    version: 1, space_id: snapshot.space_id, as_of: snapshot.as_of, timezone: snapshot.timezone,
    from: params.p_from, to: params.p_to, items: [], next_cursor: null,
    opening_balance_minor: '0', closing_balance_minor: '200', income_minor: '200', expense_minor: '0',
  }));
  const user = userEvent.setup();
  render(<MemoryRouter><PreferencesProvider><Dashboard rpc={rpc} snapshot={snapshot} /></PreferencesProvider></MemoryRouter>);
  const income = await screen.findByTestId('period-income');
  const end = screen.getByLabelText('Fim do período');
  const submit = screen.getByRole('button', { name: 'Consultar período' });
  rpc.mockClear();

  fireEvent.change(end, { target: { value: '2026-11-30' } });
  await user.click(submit);
  expect(screen.getByRole('alert')).toHaveTextContent('Informe um fim de período');
  expect(end).toHaveFocus();
  expect(end).toHaveAccessibleDescription('Informe um fim de período na data inicial ou depois dela.');
  expect(income).toBeVisible();
  expect(rpc).not.toHaveBeenCalled();

  fireEvent.change(end, { target: { value: '2026-12-01' } });
  await user.click(submit);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await waitFor(() => expect(rpc).toHaveBeenCalledWith('get_personal_period_summary', {
    p_from: '2026-12-01', p_to: '2026-12-01',
  }, expect.any(AbortSignal)));
  expect(await screen.findByTestId('period-income')).toBeVisible();
});
