import { useEffect } from 'react';

import { hasDraft } from './drafts.ts';
import { hasTextDraft } from './open-text.ts';

// The browser asks before it closes a board with a comment that nobody sent, or a text that nobody
// saved.
export function useDraftGuard(): void {
  useEffect(() => {
    const untilUnmount = new AbortController();

    globalThis.addEventListener(
      'beforeunload',
      (event) => {
        if (hasDraft() || hasTextDraft()) {
          event.preventDefault();
        }
      },
      { signal: untilUnmount.signal },
    );

    return (): void => {
      untilUnmount.abort();
    };
  }, []);
}
