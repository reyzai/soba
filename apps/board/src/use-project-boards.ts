import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import { findSiblingBoards, readBoards } from './boards.ts';

export interface ProjectBoards {
  readonly boards: readonly PublishedBoard[];
  // Asks the server for the boards of now.
  readonly refresh: () => void;
}

// The boards of the open project, for the sidebar and the header. Nothing on the server tells the page about
// another board, so a person who comes back to the window gets the boards of now.
export function useProjectBoards(
  boards: readonly PublishedBoard[],
  openBoard: string | undefined,
): ProjectBoards {
  const [shownBoards, setShownBoards] = useState(boards);

  function refresh(): void {
    startTransition(async () => {
      const read = findSiblingBoards((await readBoards()) ?? [], openBoard ?? '');

      // A server that fails gives an empty list, and the last one stays.
      if (read.length > 0) {
        setShownBoards(read);
      }
    });
  }

  const refreshOnReturn = useEffectEvent(refresh);
  const hasServer = openBoard !== undefined;

  useEffect(() => {
    if (!hasServer) {
      return undefined;
    }

    function onFocus(): void {
      refreshOnReturn();
    }

    globalThis.addEventListener('focus', onFocus);

    return (): void => {
      globalThis.removeEventListener('focus', onFocus);
    };
  }, [hasServer]);

  return { boards: shownBoards, refresh };
}
