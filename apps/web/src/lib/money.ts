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

/** Typing digits fills the cents first: "4510" becomes "45,10". Keeps only digits, so pasted "R$ 1.234,56" also works. */
export function maskCents(raw: string): string {
  const all = raw.replace(/\D/g, '');
  if (!all) return '';
  const digits = (all.replace(/^0+/, '') || '0').slice(0, 15).padStart(3, '0');
  return digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + digits.slice(-2);
}
