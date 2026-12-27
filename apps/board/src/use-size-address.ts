import { useEffect, useEffectEvent } from 'react';

import type { ScreenSize } from './screen-size.ts';

import { readSize, writeSize } from './place.ts';

// Keeps the size in the address, so a link opens the board with it. A visit of an address with another size
// changes the size, and a visit of one without a size keeps it.
export function useSizeAddress(size: ScreenSize, onVisit: (size: ScreenSize) => void): void {
  const followAddress = useEffectEvent(() => {
    const visited = readSize();

    if (visited === null) {
      writeSize(size);
    } else if (visited.name !== size.name) {
      onVisit(visited);
    }
  });

  useEffect(() => {
    writeSize(size);
  }, [size]);

  useEffect(() => {
    const untilUnmount = new AbortController();

    globalThis.addEventListener('hashchange', followAddress, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, []);
}
