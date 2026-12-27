import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void): () => void {
  const untilUnsubscribe = new AbortController();

  globalThis.addEventListener('online', onChange, { signal: untilUnsubscribe.signal });
  globalThis.addEventListener('offline', onChange, { signal: untilUnsubscribe.signal });

  return () => {
    untilUnsubscribe.abort();
  };
}

function readIsOnline(): boolean {
  return navigator.onLine;
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribe, readIsOnline);
}
