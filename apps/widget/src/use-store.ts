import type { Store } from '@asko/shared/browser';
import { useLayoutEffect, useReducer } from 'preact/hooks';

/** useSyncExternalStore, without the size of preact/compat. */
export function useStore<T>(store: Store<T>): T {
  const [, update] = useReducer<number, void>((n) => n + 1, 0);
  useLayoutEffect(() => store.subscribe(() => update()), [store]);
  return store.get();
}
