import { useEffect, useEffectEvent } from 'react';

import { isFullView } from './open-page.ts';

// A browser that keeps Escape for itself ends its full screen with it, and sends only this event. The
// event comes also on the way in, and after the board ended the full screen by itself.
export function useScreenExit(onExit: () => void): void {
  const readChange = useEffectEvent(() => {
    if (document.fullscreenElement === null && isFullView()) {
      onExit();
    }
  });

  useEffect(() => {
    const untilUnmount = new AbortController();

    document.addEventListener('fullscreenchange', readChange, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, []);
}
