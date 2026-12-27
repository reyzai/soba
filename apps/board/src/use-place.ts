import { useSyncExternalStore } from 'react';

import type { Place } from './place.ts';

import { readPlace } from './place.ts';

function subscribe(onChange: () => void): () => void {
  globalThis.addEventListener('hashchange', onChange);

  return (): void => {
    globalThis.removeEventListener('hashchange', onChange);
  };
}

function readHash(): string {
  return location.hash;
}

export function usePlace(): Place {
  const hash = useSyncExternalStore(subscribe, readHash);

  return readPlace(hash);
}
