import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

it('não permite confirmar antes da prévia válida e permite recuperar erro sem gravar', async () => {
  const user = userEvent.setup();
  const prepare = vi.fn().mockRejectedValueOnce(new Error('Prévia indisponível')).mockResolvedValue(<p>Efeitos validados fictícios</p>);
  const rpc = vi.fn<Rpc>(async (_method, params) => ({ version:1,space_id:space,operation:'category_create',request_id:params.p_request_id,
    category_id:category,account_id:null,entry_id:null,classification_id:null,revision:null,replayed:false }));
  render(<OperationDialog title="Operação com prévia" rpc={rpc} space={space} method="create_personal_category" operation="category_create"
    prepareReview={prepare} close={() => undefined} signOut={() => undefined} restoreFocus={() => undefined}
    form={review => <button onClick={() => review({ p_kind:'expense',p_name:'Categoria fictícia' })}>Preparar prévia</button>} review={() => <p>Revisão fictícia</p>} />);
  await user.click(screen.getByRole('button',{name:'Preparar prévia'}));
  await screen.findByRole('alert');expect(screen.getByRole('button',{name:'Confirmar registro'})).toBeDisabled();expect(rpc).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button',{name:'Recarregar revisão'}));
  await screen.findByText('Efeitos validados fictícios');expect(screen.getByRole('button',{name:'Confirmar registro'})).toBeEnabled();
  await user.click(screen.getByRole('button',{name:'Confirmar registro'}));await screen.findByText('Gravação confirmada pelo banco.');expect(rpc).toHaveBeenCalledOnce();
});

it('não rouba o foco de um campo quando o primeiro frame chega após a digitação', async () => {
  const frames: FrameRequestCallback[] = [];
  const schedule = vi.spyOn(globalThis,'requestAnimationFrame').mockImplementation(callback => { frames.push(callback); return frames.length; });
  try {
    const user = userEvent.setup();
    render(<OperationDialog title="Formulário fictício" rpc={vi.fn()} space={space} method="create_personal_category" operation="category_create"
      close={() => undefined} signOut={() => undefined} restoreFocus={() => undefined}
      form={() => <label>Campo fictício<input /></label>} review={() => null} />);
    const field = screen.getByRole('textbox',{name:'Campo fictício'});await user.type(field,'Exemplo');
    await act(async () => { for (const frame of frames.splice(0)) frame(0); });
    expect(field).toHaveFocus();expect(field).toHaveValue('Exemplo');
  } finally { schedule.mockRestore(); }
});

// UI timing contracts only: these mocks do not prove PostgreSQL/COMMIT behavior.
function confirmedCategoryRpc() {
  return vi.fn<Rpc>(async (_method, params) => ({ version: 1, space_id: space,
    operation: 'category_create', request_id: params.p_request_id, category_id: category,
    account_id: null, entry_id: null, classification_id: null, revision: null, replayed: false }));
}
function timingDialog(rpc: Rpc, after: () => Promise<void>, close: (confirmed: boolean) => void) {
  return <OperationDialog title="Categoria fictícia" rpc={rpc} space={space}
    method="create_personal_category" operation="category_create" after={after} close={close}
    signOut={() => undefined} restoreFocus={() => undefined}
    form={review => <button onClick={() => review({ p_kind: 'expense', p_name: 'Fictícia' })}>Preparar</button>}
    review={() => <p>Revisão fictícia</p>} />;
}
it('recibo e timer liberado não permitem sair enquanto a leitura posterior estiver pendente', async () => {
  vi.useFakeTimers();
  try {
    const rpc = confirmedCategoryRpc(), close = vi.fn();
    let finishRead!: () => void;
    const after = vi.fn(() => new Promise<void>(resolve => { finishRead = resolve; }));
    render(timingDialog(rpc, after, close));
    fireEvent.click(screen.getByRole('button', { name: 'Preparar' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar registro' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar registro' }));
    });
    expect(screen.getByRole('heading', { name: 'Registro confirmado.' })).toBeVisible();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    const done = screen.getByRole('button', { name: 'Conferir registros' });
    expect(done).toBeDisabled(); fireEvent.click(done);
    expect(close).not.toHaveBeenCalled(); expect(rpc).toHaveBeenCalledOnce(); expect(after).toHaveBeenCalledOnce();
    await act(async () => { finishRead(); });
    expect(done).toBeEnabled(); fireEvent.click(done); expect(close).toHaveBeenCalledWith(true);
    expect(rpc).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});
it('leitura concluída não libera a saída do recibo antes dos 500ms de proteção', async () => {
  vi.useFakeTimers();
  try {
    const rpc = confirmedCategoryRpc(), close = vi.fn();
    const after = vi.fn(async () => undefined);
    render(timingDialog(rpc, after, close));
    fireEvent.click(screen.getByRole('button', { name: 'Preparar' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmar registro' })); });
    const done = screen.getByRole('button', { name: 'Conferir registros' });
    expect(after).toHaveBeenCalledOnce(); expect(done).toBeDisabled();
    await act(async () => { await vi.advanceTimersByTimeAsync(499); });
    expect(done).toBeDisabled(); expect(close).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(done).toBeEnabled(); fireEvent.click(done); expect(close).toHaveBeenCalledWith(true);
    expect(rpc).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});
