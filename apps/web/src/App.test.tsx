import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { App } from './App';

it('o app publicado não tem rota nem link de demonstração: /demo não mostra dados de amostra', async () => {
  render(<MemoryRouter initialEntries={['/demo']}><App /></MemoryRouter>);
  expect(await screen.findByRole('heading', { level: 1 }, { timeout: 10000 })).toBeVisible();
  expect(screen.queryByText(/dados fictícios, sem gravação/)).not.toBeInTheDocument();
  expect(document.querySelectorAll('a[href^="/demo"]')).toHaveLength(0);
});
