import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, CirclePlus, Inbox, TriangleAlert, Wallet, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatMinor, civilLabel } from '../lib/money';
import type { MovementKind, MovementView } from '../data/demo';
import { usePreferences } from './preferences';

export function Money({ minor, prefix = '', className = '' }: { minor: string; prefix?: string; className?: string }) {
  const { hidden } = usePreferences();
  return hidden ? <span className={`money masked ${className}`} aria-label="Valor oculto">••••</span> :
    <span className={`money ${className}`}>{prefix}{formatMinor(minor)}</span>;
}
export function PageHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  return <div className="page-heading flex items-end justify-between gap-4">
    <div><p className="eyebrow">SEU ESPAÇO PESSOAL</p><h1 id="page-title" tabIndex={-1}>{title}</h1><p className="subtitle">{subtitle}</p></div>{children}
  </div>;
}
export const kindLabel: Record<MovementKind, string> = { opening: 'Abertura', income: 'Receita', expense: 'Despesa', transfer: 'Transferência' };
const icons: Record<MovementKind, LucideIcon> = { opening: Wallet, income: ArrowDownLeft, expense: ArrowUpRight, transfer: ArrowLeftRight };
export function MovementRow({ movement, onSelect }: { movement: MovementView; onSelect: (entry: MovementView) => void }) {
  const Icon = icons[movement.kind];
  return <li><button className="movement-row" onClick={() => onSelect(movement)}>
    <span className={`movement-icon ${movement.kind}`}><Icon size={20} aria-hidden="true" /></span>
    <span className="movement-description"><strong>{movement.description}</strong><span>{movement.account}{movement.destination && <> → {movement.destination}</>}</span></span>
    <span className="movement-value"><Money minor={movement.amountMinor} prefix={movement.kind === 'expense' ? '− ' : movement.kind === 'income' ? '+ ' : ''} /><span>{kindLabel[movement.kind]}</span></span>
  </button></li>;
}
export function MovementList({ movements, onSelect }: { movements: MovementView[]; onSelect: (entry: MovementView) => void }) {
  const dates = [...new Set(movements.map(m => m.date))];
  return <div>{dates.map(date => <section className="movement-group" key={date} aria-label={`Movimentos de ${civilLabel(date)}`}>
    <h3>{civilLabel(date)}</h3><ul className="movement-list">{movements.filter(m => m.date === date).map(m => <MovementRow key={m.id} movement={m} onSelect={onSelect} />)}</ul>
  </section>)}</div>;
}
export function StatePanel({ state }: { state: 'loading' | 'empty' | 'error' }) {
  const { setScenario } = usePreferences();
  const content = {
    loading: { icon: CirclePlus, title: 'Organizando a amostra…', text: 'Este é um exemplo do estado de carregamento. Nenhuma conexão está sendo feita.', action: 'Mostrar amostra' },
    empty: { icon: Inbox, title: 'Seu espaço pode começar assim', text: 'Sem contas ou movimentações nesta demonstração. Você pode voltar à amostra quando quiser.', action: 'Restaurar amostra' },
    error: { icon: TriangleAlert, title: 'Um erro também precisa ser claro', text: 'Este erro é simulado. Seus dados não foram enviados e nenhuma informação foi gravada.', action: 'Tentar novamente na demonstração' },
  }[state];
  const Icon = content.icon;
  return <section className="panel state-panel" aria-label="Estado demonstrativo">
    <div className={`state-symbol ${state}`}><Icon size={28} aria-hidden="true" /></div>
    <div role={state === 'error' ? 'alert' : 'status'}><h2>{content.title}</h2><p>{content.text}</p></div>
    {state === 'loading' && <div className="skeleton-lines" aria-hidden="true"><i /><i /><i /></div>}
    <button className="button secondary" onClick={() => setScenario('ready')}>{content.action}</button>
  </section>;
}
