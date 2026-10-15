import { useCallback, useEffect, useState } from 'react';
import type { Page, Params, Rpc } from './contracts';

// Query/cursor state is memory-only. Loading is derived, not synchronized by effects.
export function usePage<T extends { id: string }>(rpc: Rpc, method: string, params: Params, space: string, parse: (value: unknown, space: string) => Page<T>) {
  const encoded = JSON.stringify(params), key = `${space}:${method}:${encoded}`;
  const [selection, setSelection] = useState<{ key: string; cursor: Params | null; revision: number }>({ key, cursor: null, revision: 0 });
  if (selection.key !== key) setSelection({ key, cursor: null, revision: 0 });
  const cursor = selection.key === key ? selection.cursor : null;
  const token = `${key}:${JSON.stringify(cursor)}:${selection.revision}`;
  const [loaded, setLoaded] = useState<{ key: string; token: string; page: Page<T>; error: boolean }>({ key: '', token: '', page: { items: [], next_cursor: null }, error: false });
  useEffect(() => {
    const abort = new AbortController(); let active = true;
    void rpc(method, { ...JSON.parse(encoded), p_cursor: cursor }, abort.signal).then(value => {
      const next = parse(value, space);
      if (active) setLoaded(old => ({ key, token, error: false, page: { ...next, items: cursor && old.key === key ? [...old.page.items, ...next.items.filter(i => !old.page.items.some(o => o.id === i.id))] : next.items } }));
    }).catch(() => { if (active) setLoaded(old => ({ key, token, error: true, page: cursor && old.key === key ? old.page : { items: [], next_cursor: null } })); });
    return () => { active = false; abort.abort(); };
  }, [rpc, method, encoded, space, parse, cursor, key, token]);
  const loading = loaded.token !== token;
  const page = loaded.key === key && (!loading || cursor) ? loaded.page : { items: [], next_cursor: null };
  const reload = useCallback(() => setSelection(old => ({ ...old, cursor: null, revision: old.revision + 1 })), []);
  return { ...page, loading, error: !loading && loaded.error, reload, more: () => { if (!loading && page.next_cursor) setSelection(old => ({ ...old, cursor: page.next_cursor })); } };
}
