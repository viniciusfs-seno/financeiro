import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { OperationDialog } from './OperationDialog';
import type { Params, Rpc } from './contracts';

const space = '10000000-0000-4000-8000-000000000001', category = '20000000-0000-4000-8000-000000000001';
it('mantém pedido incerto, bloqueia edição e após confirmar repete somente leitura', async () => {
  let online = false; const posted: Params[] = [];
  let failFirst!: (error: Error) => void;
  const rpc = vi.fn<Rpc>(async (method, params) => {
    if (method === 'get_personal_operation_receipt') throw new Error('Offline');
    posted.push(params); if (!online) return await new Promise((_resolve, reject) => { failFirst = reject; });
    return { version: 1, space_id: space, operation: 'category_create', request_id: params.p_request_id, category_id: category, account_id: null, entry_id: null, classification_id: null, revision: null, replayed: true };
  });
  const after = vi.fn().mockRejectedValueOnce(new Error('Leitura indisponível')).mockResolvedValue(undefined);
  const close = vi.fn(); const user = userEvent.setup();
  render(<OperationDialog title="Categoria fictícia" rpc={rpc} space={space} method="create_personal_category" operation="category_create" after={after} close={close} signOut={() => undefined} restoreFocus={() => undefined}
    form={review => <button onClick={() => review({ p_kind: 'expense', p_name: 'Categoria fictícia' })}>Preparar categoria</button>} review={r => <p>{String(r.p_name)}</p>} />);
  await user.click(screen.getByRole('button', { name: 'Preparar categoria' }));
  await user.dblClick(screen.getByRole('button', { name: 'Confirmar registro' }));
  expect(posted).toHaveLength(1); failFirst(new Error('Offline')); await screen.findByRole('button', { name: 'Verificar e tentar novamente' });
  expect(screen.getByRole('button', { name: 'Voltar e revisar' })).toBeDisabled(); expect(posted).toHaveLength(1);
  online = true; await user.click(screen.getByRole('button', { name: 'Verificar e tentar novamente' }));
  await screen.findByText('Gravação confirmada pelo banco.');expect(posted).toHaveLength(2);expect(posted[0]).toEqual(posted[1]);
  expect(screen.getByRole('alert')).toHaveTextContent('Registro confirmado');
  await user.click(screen.getByRole('button', { name: 'Atualizar informações' }));
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());expect(posted).toHaveLength(2);expect(after).toHaveBeenCalledTimes(2);expect(close).not.toHaveBeenCalled();
});
it('conflito de revisão exige sair e consultar novamente, sem outro envio', async () => {
  const rpc = vi.fn<Rpc>().mockRejectedValue({ details: 'CLASSIFICATION_CONFLICT' }), close = vi.fn(), signOut = vi.fn();const user = userEvent.setup();
  render(<OperationDialog title="Classificação" rpc={rpc} space={space} method="classify_personal_movement" operation="movement_classify" close={close} signOut={signOut} restoreFocus={() => undefined}
    form={review => <button onClick={() => review({ p_entry_id: category, p_category_id: null, p_expected_revision: '1', p_reason: 'Fictício' })}>Preparar alteração</button>} review={() => <p>Alteração fictícia</p>} />);
  await user.click(screen.getByRole('button', { name: 'Preparar alteração' }));await user.click(screen.getByRole('button', { name: 'Confirmar registro' }));
  expect(screen.getByRole('alert')).toHaveTextContent('outra aba');expect(screen.queryByRole('button', { name: 'Verificar e tentar novamente' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Voltar e revisar' })).toBeDisabled();await user.click(screen.getByRole('button', { name: 'Fechar e conferir registros' }));expect(close).toHaveBeenCalledWith(false);expect(rpc).toHaveBeenCalledOnce();
});
