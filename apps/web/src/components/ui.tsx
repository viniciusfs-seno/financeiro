import { formatMinor } from '../lib/money';
import { usePreferences } from './preferences';

export function Money({ minor, prefix = '', className = '' }: { minor: string; prefix?: string; className?: string }) {
  const { hidden } = usePreferences();
  return hidden ? <span className={`money masked ${className}`} aria-label="Valor oculto">••••</span> :
    <span className={`money ${className}`}>{prefix}{formatMinor(minor)}</span>;
}
