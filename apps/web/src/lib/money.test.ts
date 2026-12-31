import { describe, expect, it } from 'vitest';
import { formatMinor , maskCents } from './money';

describe('precisão da apresentação', () => {
  it('formata agregados além de Number.MAX_SAFE_INTEGER sem perder centavos', () => {
    expect(formatMinor('9900000000000001')).toBe('R$ 99.000.000.000.000,01');
    expect(formatMinor('-9900000000000001')).toBe('−R$ 99.000.000.000.000,01');
    expect(formatMinor('1')).toBe('R$ 0,01');
    expect(formatMinor('0')).toBe('R$ 0,00');
    for (const invalid of ['1.2','1e6','NaN','']) expect(() => formatMinor(invalid)).toThrow();
  });
});

it('preenche os centavos primeiro e aceita colar valores formatados', () => {
  expect(['', '4', '45', '451', '4510', '0', '00', '0,00', '100,00', '123456789', 'R$ 1.234,56', 'abc'].map(maskCents))
    .toEqual(['', '0,04', '0,45', '4,51', '45,10', '0,00', '0,00', '0,00', '100,00', '1.234.567,89', '1.234,56', '']);
});
