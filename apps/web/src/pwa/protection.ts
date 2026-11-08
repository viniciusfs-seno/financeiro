import {useLayoutEffect, useRef, useSyncExternalStore} from 'react';

// Booleans only, per JS application instance; never contains an ID or payload.
const pending = new Set<symbol>();
const listeners = new Set<() => void>();
export function hasProtectedOperation() {return pending.size > 0;}
function subscribe(listener: () => void) {listeners.add(listener); return () => {listeners.delete(listener);};}
export function useProtectedOperations() {return useSyncExternalStore(subscribe, hasProtectedOperation, () => false);}
export function useOperationProtection(blocked: boolean) {
  const key = useRef(Symbol());
  useLayoutEffect(() => {
    const id = key.current;
    if (blocked) pending.add(id);
    for (const listener of listeners) listener();
    return () => {pending.delete(id); for (const listener of listeners) listener();};
  }, [blocked]);
}
