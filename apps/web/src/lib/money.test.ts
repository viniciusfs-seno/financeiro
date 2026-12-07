import { describe, expect, it } from 'vitest';
import { formatMinor , maskCents } from './money';
import { getDemoSnapshot } from '../data/demo';

describe('precisão da apresentação', () => {
  it('formata agregados além de Number.MAX_SAFE_INTEGER sem perder centavos', () => {
    expect(formatMinor('9900000000000001')).toBe('R$ 99.000.000.000.000,01');
    expect(formatMinor('-9900000000000001')).toBe('−R$ 99.000.000.000.000,01');
    expect(formatMinor('1')).toBe('R$ 0,01');
    expect(formatMinor('0')).toBe('R$ 0,00');
    for (const invalid of ['1.2','1e6','NaN','']) expect(() => formatMinor(invalid)).toThrow();
  });
  it('deriva a amostra de eventos S0 e exclui abertura/transferência da receita e consumo', () => {
    const snapshot = getDemoSnapshot();
    expect(snapshot.balanceMinor).toBe('96500');
    expect(snapshot.accounts.map(a => a.balanceMinor)).toEqual(['86500','10000']);
    expect(snapshot.expenseMinor).toBe('3500');
    expect(snapshot.incomeMinor).toBe('0');
    snapshot.accounts[0].balanceMinor = '0';
    expect(getDemoSnapshot().accounts[0].balanceMinor).toBe('86500');
  });
});

it('preenche os centavos primeiro e aceita colar valores formatados', () => {
  expect(['', '4', '45', '451', '4510', '0', '00', '0,00', '100,00', '123456789', 'R$ 1.234,56', 'abc'].map(maskCents))
    .toEqual(['', '0,04', '0,45', '4,51', '45,10', '0,00', '0,00', '0,00', '100,00', '1.234.567,89', '1.234,56', '']);
});
