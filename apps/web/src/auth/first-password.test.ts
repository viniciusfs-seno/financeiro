import {describe, expect, it} from 'vitest';
import {firstPasswordValid} from '../../../../supabase/functions/_shared/first-password.ts';

describe('senha de primeiro acesso', () => {
  it.each(['Abc!rio507Azul', 'Estação!Noite5'])('aceita senha forte (%s)', value => {
    expect(firstPasswordValid(value)).toBe(true);
  });
  it.each(['Abc!rio123Azul', 'Abc!rio321Azul', 'Abc!rio111Azul', 'Abc!rio789Azul',
    'abc!rio507azul', 'ABC!RIO507AZUL', 'Abcrio507Azul', 'Abc!rioAzul', 'A!a5',
    'Abc!rio507Azul' + 'á'.repeat(32), 'Abc!rio507Azul\n'])('recusa senha fora da política (%s)', value => {
    expect(firstPasswordValid(value)).toBe(false);
  });
});
