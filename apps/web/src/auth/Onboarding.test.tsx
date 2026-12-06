import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Onboarding } from './Onboarding';
import { OnboardingInputError } from './contracts';

it('valida negativos, conserva centavos e repete o mesmo pedido após incerteza', async () => {
  const submit = vi.fn().mockRejectedValue(new Error('Conexão indisponível'));
  const user = userEvent.setup();
  render(<Onboarding submit={submit} signOut={() => undefined} />);
  const amount = screen.getByLabelText('Saldo inicial (R$)');
  await user.clear(amount); await user.type(amount, '-1,00');
  await user.click(screen.getByRole('button', { name: 'Revisar primeiro uso' }));
  expect(screen.getByRole('alert')).toHaveTextContent('zero ou positivo');
  await user.clear(amount); await user.type(amount, '1.234,56');
  await user.click(screen.getByRole('button', { name: 'Revisar primeiro uso' }));
  expect(screen.getByText('R$ 1.234,56')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Criar meu espaço' }));
  expect(screen.getByRole('button', { name: 'Voltar e revisar' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Verificar e tentar novamente' }));
  expect(submit).toHaveBeenCalledTimes(2);
  expect(submit.mock.calls[0][0]).toEqual(submit.mock.calls[1][0]);
  expect(submit.mock.calls[0][0].p_opening_amount_minor).toBe('123456');
});

it('permite revisar somente após rejeição definitiva e contexto não iniciado', async () => {
  const submit = vi.fn().mockRejectedValue(new OnboardingInputError());
  const user = userEvent.setup();
  render(<Onboarding submit={submit} signOut={() => undefined} />);
  await user.click(screen.getByRole('button', { name: 'Revisar primeiro uso' }));
  await user.click(screen.getByRole('button', { name: 'Criar meu espaço' }));
  expect(screen.getByRole('alert')).toHaveTextContent('banco recusou');
  await user.click(screen.getByRole('button', { name: 'Voltar e revisar' }));
  expect(screen.getByLabelText('Saldo inicial (R$)')).toHaveValue('0,00');
});

it('orienta o saldo de abertura no piloto e preserva a revisão com saldo zero', async () => {
  const submit = vi.fn().mockResolvedValue(undefined);
  const user = userEvent.setup();
  render(<Onboarding submit={submit} signOut={() => undefined} live />);
  expect(screen.getByRole('heading', { name: 'Configure sua primeira conta' })).toBeVisible();
  expect(screen.getByLabelText('Saldo inicial (R$)')).toHaveAccessibleDescription(/Se ela estava zerada, deixe R\$ 0,00/);
  await user.click(screen.getByRole('button', { name: 'Revisar primeiro uso' }));
  expect(submit).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Criar meu espaço' }));
  expect(submit).toHaveBeenCalledWith(expect.objectContaining({ p_opening_amount_minor: '0' }), true);
});
