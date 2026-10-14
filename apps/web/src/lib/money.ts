/** Presentation accepts decimal strings: never coerce API money through Number. */
export function formatMinor(minor: string): string {
  if (!/^-?\d+$/.test(minor)) throw new Error('Centavos devem ser uma string inteira.');
  const value = BigInt(minor);
  const abs = value < 0n ? -value : value;
  const whole = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${value < 0n ? '−' : ''}R$ ${whole},${(abs % 100n).toString().padStart(2, '0')}`;
}

export function civilLabel(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}
