export const passwordChecks = [
  ['length', 'De 12 caracteres a 72 bytes', (value: string) => [...value].length >= 12 && new TextEncoder().encode(value).length <= 72],
  ['upper', 'Uma letra maiúscula', (value: string) => /\p{Lu}/u.test(value)],
  ['lower', 'Uma letra minúscula', (value: string) => /\p{Ll}/u.test(value)],
  ['number', 'Um número', (value: string) => /[0-9]/.test(value)],
  ['special', 'Um caractere especial', (value: string) => /[\p{P}\p{S}]/u.test(value)],
  ['sequence', 'Sem padrões numéricos como 123, 321 ou 111', (value: string) => {
    for (let i = 0; i + 2 < value.length; i++) {
      const trio = value.slice(i, i + 3);
      if (!/^[0-9]{3}$/.test(trio)) continue;
      const [a, b, c] = [...trio].map(Number);
      if (b - a === c - b && Math.abs(b - a) <= 1) return false;
    }
    return true;
  }],
] as const;

export function firstPasswordValid(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 72 &&
    !/[\p{Cc}\p{Cs}]/u.test(value) && passwordChecks.every(([, , check]) => check(value));
}
