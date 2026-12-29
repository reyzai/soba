import { useSyncExternalStore } from 'react';

import type { Place } from './place.ts';

import { readPlace } from './place.ts';

export function subscribeToHash(onChange: () => void): () => void {
  globalThis.addEventListener('hashchange', onChange);

  return (): void => {
    globalThis.removeEventListener('hashchange', onChange);
  };
}

function readHash(): string {
  return location.hash;
}

export function usePlace(): Place {
  const hash = useSyncExternalStore(subscribeToHash, readHash);

  return readPlace(hash);
}
