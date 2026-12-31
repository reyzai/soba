import { useEffect, useState } from 'react';

import type { BoardVersion } from './screens.ts';

import { findEarlierVersion, saveSeenVersion } from './seen-versions.ts';

// The version from the end of the last visit. Null on the first visit, and while nothing is newer.
export function useSeenVersion(version: BoardVersion | null): BoardVersion | null {
  const board = version?.board;

  const [visit, setVisit] = useState(() => ({
    board,
    earlier: board === undefined ? null : findEarlierVersion(board),
  }));

  if (visit.board !== board) {
    setVisit({ board, earlier: board === undefined ? null : findEarlierVersion(board) });
  }

  const { earlier } = visit;

  useEffect(() => {
    if (version === null) {
      return undefined;
    }

    const shown = version;
    const untilEnd = new AbortController();

    function saveWhenHidden(): void {
      if (document.visibilityState === 'hidden') {
        saveSeenVersion(shown, earlier?.version ?? null);
      }
    }

    document.addEventListener('visibilitychange', saveWhenHidden, { signal: untilEnd.signal });

    return (): void => {
      untilEnd.abort();
    };
  }, [earlier, version]);

  return earlier !== null && earlier.version !== version?.version ? earlier : null;
}
