import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DemoApp } from './DemoApp';

function setup(path = '/demo') {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={[path]}><DemoApp /></MemoryRouter>);
  return user;
}

describe('fundação visual', () => {
  it('identifica demonstração e navega pelos quatro destinos', async () => {
    const user = setup();
    expect(screen.getByText(/dados fictícios, sem gravação/)).toBeVisible();
    expect(screen.getByRole('heading',{name:'Panorama'})).toBeVisible();
    const nav = within(screen.getByRole('navigation',{name:'Navegação principal'}));
    for (const name of ['Movimentações','Contas','Ajustes','Panorama']) {
      await user.click(nav.getByRole('link',{name}));
      expect(screen.getByRole('heading',{level:1,name})).toBeVisible();
    }
  });
  it('filtra por descrição/tipo e recupera resultados vazios', async () => {
    const user = setup('/demo/movimentacoes');
    await user.type(screen.getByRole('textbox',{name:'Buscar movimentação'}),'inexistente');
    expect(screen.getByRole('heading',{name:'Nada por aqui com esses filtros'})).toBeVisible();
    await user.click(screen.getByRole('button',{name:'Limpar filtros'}));
    await user.selectOptions(screen.getByRole('combobox',{name:'Tipo de movimentação'}),'expense');
    expect(screen.getByText('Almoço no bairro')).toBeVisible();
    expect(screen.queryByText('Saldo de abertura')).not.toBeInTheDocument();
  });
  it('oculta valores também nos detalhes, muda tema e não usa armazenamento', async () => {
    const local = vi.spyOn(Storage.prototype,'setItem');
    const user = setup();
    await user.click(screen.getByRole('button',{name:'Ocultar valores'}));
    expect(screen.queryByText('R$ 965,00')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button',{name:/Almoço no bairro/}));
    const dialog = within(screen.getByRole('dialog',{name:'Detalhes da amostra'}));
    expect(dialog.getByLabelText('Valor oculto')).toBeVisible();
    expect(dialog.queryByText('R$ 35,00')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button',{name:'Ativar tema escuro'}));
    expect(document.documentElement).toHaveAttribute('data-theme','dark');
    expect(local).not.toHaveBeenCalled(); local.mockRestore();
  });
  it('valida valor, revisa a simulação e confirma sem alterar os saldos', async () => {
    const user = setup();
    await user.click(screen.getByRole('button',{name:'Novo lançamento'}));
    let dialog = within(screen.getByRole('dialog',{name:'Novo lançamento'}));
    await user.type(dialog.getByLabelText('Valor da despesa'),'0');
    await user.click(dialog.getByRole('button',{name:'Revisar demonstração'}));
    expect(dialog.getByRole('alert')).toHaveTextContent('Revise os campos');
    await user.clear(dialog.getByLabelText('Valor da despesa'));
    await user.type(dialog.getByLabelText('Valor da despesa'),'1.234,56');
    await user.click(dialog.getByRole('button',{name:'Revisar demonstração'}));
    dialog = within(screen.getByRole('dialog',{name:'Novo lançamento'}));
    expect(dialog.getByText('R$ 1.234,56')).toBeVisible();
    await user.dblClick(dialog.getByRole('button',{name:'Confirmar simulação'}));
    expect(dialog.getByRole('status')).toHaveTextContent('Nenhum dado foi gravado.');
    await waitFor(() => expect(dialog.getByRole('button',{name:'Voltar ao meu espaço'})).toBeEnabled());
    await user.click(dialog.getByRole('button',{name:'Voltar ao meu espaço'}));
    expect(screen.getByText('R$ 965,00')).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('recusa transferência para a mesma conta e permite cancelar sem gravação', async () => {
    const user = setup('/demo/novo-lancamento');
    const dialog = within(screen.getByRole('dialog',{name:'Novo lançamento'}));
    await user.click(dialog.getByRole('button',{name:'Transferência'}));
    await user.type(dialog.getByLabelText('Valor da transferência'),'100,00');
    await user.selectOptions(dialog.getByLabelText('Conta de destino'),'bank');
    await user.click(dialog.getByRole('button',{name:'Revisar demonstração'}));
    expect(dialog.getByText('Escolha uma conta de destino diferente da origem.')).toBeVisible();
    await user.click(dialog.getByRole('button',{name:'Cancelar'}));
    expect(screen.getByRole('heading',{name:'Panorama'})).toBeVisible();
  });
  it('explora estados vazio, erro e carregamento com recuperação explícita', async () => {
    const user = setup('/demo/ajustes');
    const nav = within(screen.getByRole('navigation',{name:'Navegação principal'}));
    for (const [value, title] of [['empty','Seu espaço pode começar assim'],['error','Um erro também precisa ser claro'],['loading','Organizando a amostra…']]) {
      await user.selectOptions(screen.getByLabelText('Como o espaço se apresenta'),value);
      await user.click(nav.getByRole('link',{name:'Panorama'}));
      expect(screen.getByRole('heading',{name:title})).toBeVisible();
      await user.click(nav.getByRole('link',{name:'Ajustes'}));
    }
    await user.selectOptions(screen.getByLabelText('Como o espaço se apresenta'),'ready');
    await user.click(nav.getByRole('link',{name:'Panorama'}));
    expect(screen.getByText('R$ 965,00')).toBeVisible();
  });
  it('mostra retorno seguro para uma rota inexistente', () => {
    setup('/inexistente');
    expect(screen.getByRole('heading',{name:'Este caminho ainda não existe'})).toBeVisible();
    expect(screen.getByRole('link',{name:'Ir para o Panorama'})).toHaveAttribute('href','/demo');
  });
});
