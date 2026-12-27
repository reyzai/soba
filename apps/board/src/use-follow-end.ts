import { onPersonInput } from '@soba/bridge';
import { useEffect } from 'react';

import { room } from './room.ts';

// Each own movement ends the follow, on the board and in a page.
export function useFollowEnd(): void {
  useEffect(() => {
    const untilUnmount = new AbortController();
    const { signal } = untilUnmount;

    function stopFollow(): void {
      room.stopFollow();
    }

    onPersonInput(stopFollow, { signal });

    globalThis.addEventListener(
      'page-message',
      ({ message }) => {
        if (message.type === 'input') {
          stopFollow();
        }
      },
      { signal },
    );

    return (): void => {
      untilUnmount.abort();
    };
  }, []);
}
