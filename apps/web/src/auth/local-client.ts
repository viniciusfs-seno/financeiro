import { createClient } from '@supabase/supabase-js';

export const SESSION_KEY = 'financeiro.local.auth';
export interface LocalConfig { url: string; key: string; profile?: 'homologacao' | 'piloto' }

export function rehearsalConfig(profile: string | undefined, url: string | undefined, key: string | undefined, expectedOrigin: string | undefined, currentOrigin: string): LocalConfig | null {
  if (profile === 'homologacao-https-local') {
    if (currentOrigin !== 'https://127.0.0.1:4174' || url !== 'https://127.0.0.1:15424') return null;
    const config = localConfig('http://127.0.0.1:15421', key);
    return config && { ...config, url, profile: 'homologacao' };
  }
  if (profile === 'homologacao-local') {
    if (currentOrigin !== 'http://127.0.0.1:4173') return null;
    const config = localConfig(url, key);
    return config && { ...config, profile: 'homologacao' };
  }
  if ((profile !== 'homologacao' && profile !== 'piloto') || !url || !key || !expectedOrigin || currentOrigin !== expectedOrigin) return null;
  if (!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(expectedOrigin) || !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)) return null;
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return null;
  return { url, key, profile };
}
export function localConfig(url?: string, key?: string): LocalConfig | null {
  if (!url || !key) return null;
  try {
    const parsed = new URL(url);
    if (!['http://127.0.0.1:15421', 'http://localhost:15421'].includes(parsed.origin) || parsed.pathname !== '/' || parsed.search || parsed.hash || parsed.username || parsed.password) return null;
    // Only public keys. A service role JWT must fail closed before SDK creation.
    const publicKey = key.startsWith('sb_publishable_') || JSON.parse(atob(key.split('.')[1])).role === 'anon';
    return publicKey ? { url: parsed.origin, key } : null;
  } catch { return null; }
}
export function authStorage(storage: Storage, channelKey: string, active: () => boolean, namespace = SESSION_KEY) {
  const slot = (key: string) => namespace + key.slice(channelKey.length);
  return {
    getItem: (key: string) => active() ? storage.getItem(slot(key)) : null,
    setItem: (key: string, value: string) => { if (active()) storage.setItem(slot(key), value); },
    removeItem: (key: string) => { if (active()) storage.removeItem(slot(key)); },
  };
}
export function clearAuthStorage() {
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(SESSION_KEY) || key.startsWith('financeiro.homologacao.auth.')) sessionStorage.removeItem(key);
  }
}
export function createLocalClient(config: LocalConfig) {
  let active = true;
  const abort = new AbortController();
  // The SDK uses storageKey for BroadcastChannel too. A unique channel prevents
  // sign-in in one tab from replacing another tab's sessionStorage session.
  const namespace = config.profile ? `financeiro.homologacao.auth.${config.url}` : SESSION_KEY;
  const channelKey = namespace + '.' + crypto.randomUUID();
  const client = createClient(config.url, config.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
      storageKey: channelKey, storage: authStorage(sessionStorage, channelKey, () => active, namespace) },
    global: { fetch: (input, init) => navigator.onLine === false ? Promise.reject(new TypeError('Conexão indisponível')) : fetch(input, { ...init, cache: 'no-store',
      signal: init?.signal ? AbortSignal.any([abort.signal, init.signal]) : abort.signal }) },
  });
  return { client, dispose() { active = false; abort.abort(); void client.auth.dispose(); } };
}
