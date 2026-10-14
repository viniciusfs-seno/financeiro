import * as Dialog from '@radix-ui/react-dialog';
import { useRef } from 'react';
import { X } from 'lucide-react';
import type { MovementView } from '../data/demo';
import { civilLabel } from '../lib/money';
import { kindLabel, Money } from './ui';

export function DetailDialog({ movement, close }: { movement: MovementView | null; close: () => void }) {
  const opener = useRef<HTMLElement | null>(null);
  return <Dialog.Root open={!!movement} onOpenChange={open => { if (!open) close(); }}><Dialog.Portal>
    <Dialog.Overlay className="dialog-overlay" />
    <Dialog.Content className="dialog-content detail-dialog" aria-describedby="detail-description"
      onOpenAutoFocus={() => { opener.current = document.activeElement as HTMLElement | null; }}
      onCloseAutoFocus={event => { event.preventDefault(); opener.current?.focus(); }}>
      <Dialog.Title>Detalhes da amostra</Dialog.Title>
      <Dialog.Description id="detail-description">Dado fictício para conhecer a experiência. Sem gravação.</Dialog.Description>
      <Dialog.Close className="icon-button dialog-close" aria-label="Fechar detalhes"><X size={20} /></Dialog.Close>
      {movement && <><div className="detail-amount"><Money minor={movement.amountMinor} /></div>
        <dl className="detail-list"><div><dt>Descrição</dt><dd>{movement.description}</dd></div>
          <div><dt>Tipo</dt><dd>{kindLabel[movement.kind]}</dd></div>
          <div><dt>Data de referência</dt><dd>{civilLabel(movement.date)}</dd></div>
          <div><dt>Conta{movement.destination ? ' de origem' : ''}</dt><dd>{movement.account}</dd></div>
          {movement.destination && <div><dt>Conta de destino</dt><dd>{movement.destination}</dd></div>}
          <div><dt>Origem</dt><dd>Demonstração</dd></div></dl>
        {movement.kind === 'opening' && <p className="callout">Abertura compõe o saldo. Não é receita do período.</p>}
        {movement.kind === 'transfer' && <p className="callout">Transferir entre suas contas não cria receita ou despesa.</p>}
      </>}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
