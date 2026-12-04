import { describe, expect, it } from 'vitest';
import { authStorage, localConfig, rehearsalConfig } from './local-client';
import { readContext, readSnapshot } from './contracts';
const id = '11111111-1111-4111-8111-111111111111';
const payload = { version: 1, space_id: id, space_name: 'Fictício', timezone: 'Pacific/Kiritimati', as_of: '2026-10-14', total_balance_minor: '9900000000000001', opening: null,
  accounts: [{ id, name: 'Conta', currency: 'BRL', balance_minor: '9900000000000001', archived_at: null }] };
describe('fronteira Auth e financeira S1-B', () => {
  it('preserva agregados acima de MAX_SAFE_INTEGER e recusa dinheiro numérico', () => {
    expect(readSnapshot(payload).total_balance_minor).toBe('9900000000000001');
    expect(() => readSnapshot({ ...payload, total_balance_minor: Number('9900000000000001') })).toThrow();
    expect(() => readSnapshot({ ...payload, accounts: [{ ...payload.accounts[0], balance_minor: 1 }] })).toThrow();
    expect(() => readSnapshot({ ...payload, total_balance_minor: '9900000000000000' })).toThrow();
  });
  it('recusa resposta sem versão, data inválida, fuso inválido e contexto incompleto', () => {
    for (const changed of [{ version: 2 }, { as_of: '2026-02-30' }, { timezone: 'Ficticio/NaoExiste' }, { accounts: [...payload.accounts, ...payload.accounts] }]) expect(() => readSnapshot({ ...payload, ...changed })).toThrow();
    expect(() => readContext({ version: 1, state: 'ready' })).toThrow();
    expect(readContext({ version: 1, state: 'legacy_review_required' }).state).toBe('legacy_review_required');
  });
  it('rejeita destinos remotos, URL com credenciais e chaves privilegiadas', () => {
    const anon = 'e30.' + btoa(JSON.stringify({ role: 'anon' })) + '.x';
    const admin = 'e30.' + btoa(JSON.stringify({ role: 'service_role' })) + '.x';
    expect(localConfig('http://127.0.0.1:15421', anon)?.url).toBe('http://127.0.0.1:15421');
    expect(localConfig('http://localhost:15421', anon)?.url).toBe('http://localhost:15421');
    for (const url of ['https://abc.supabase.co', 'http://127.0.0.1:55421', 'http://localhost:55421', 'http://127.0.0.1:54321', 'http://x:y@127.0.0.1:15421', 'http://127.0.0.1:15421/?x=1']) expect(localConfig(url, anon)).toBeNull();
    for (const key of [admin, 'sb_secret_fake', 'invalid']) expect(localConfig('http://127.0.0.1:15421', key)).toBeNull();
  });
  it('isola canais entre instâncias e impede escrita da instância descartada', () => {
    const storage = sessionStorage; storage.clear(); let active = true;
    const first = authStorage(storage, 'channel-a', () => active);
    const second = authStorage(storage, 'channel-b', () => true);
    first.setItem('channel-a', 'session');
    expect(second.getItem('channel-b')).toBe('session');
    expect(storage.getItem('channel-a')).toBeNull();
    active = false; first.setItem('channel-a', 'stale'); first.removeItem('channel-a');
    expect(second.getItem('channel-b')).toBe('session'); storage.clear();
  });
  it('exige perfil explícito, origens exatas e chave publicável na homologação HTTPS', () => {
    const api = 'https://abcdefghijklmnopqrst.supabase.co';
    const origin = 'https://homologacao.example.invalid';
    const key = 'sb_publishable_sintetica';
    expect(rehearsalConfig('homologacao', api, key, origin, origin)).toEqual({url:api,key,profile:'homologacao'});
    expect(rehearsalConfig(undefined, api, key, origin, origin)).toBeNull();
    expect(rehearsalConfig('homologacao', api, key, origin, origin + '.invalid')).toBeNull();
    expect(rehearsalConfig('homologacao', api + '/rest', key, origin, origin)).toBeNull();
    expect(rehearsalConfig('homologacao', api, 'sb_secret_sintetica', origin, origin)).toBeNull();
    expect(rehearsalConfig('homologacao-local', 'http://127.0.0.1:15421', key, origin, origin)).toBeNull();
    expect(rehearsalConfig('homologacao-local', 'http://127.0.0.1:15421', key, undefined, 'http://127.0.0.1:4173')?.profile).toBe('homologacao');
    expect(rehearsalConfig('homologacao-https-local', 'https://127.0.0.1:15424', key, undefined, 'https://127.0.0.1:4174')?.profile).toBe('homologacao');
    expect(rehearsalConfig('homologacao-https-local', 'https://127.0.0.1:15424', key, undefined, origin)).toBeNull();
    expect(rehearsalConfig('homologacao-https-local', api, key, undefined, 'https://127.0.0.1:4174')).toBeNull();
  });
});
