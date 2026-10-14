import { describe, expect, it } from 'vitest';
import { formatMinor } from './money';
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
