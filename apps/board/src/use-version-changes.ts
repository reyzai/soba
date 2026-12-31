import { startTransition, useEffect, useState } from 'react';

import type { Stories } from './screens.ts';
import type { BaselineReading, BoardChanges } from './state-changes.ts';

import { readBaseline, toBoardChanges } from './state-changes.ts';

interface BaselineRead {
  readonly hasFailed: boolean;
  // Null before the first one, and after a read that failed.
  readonly reading: BaselineReading | null;
}

export interface StateChanges {
  // Null while nobody knows them.
  readonly changes: BoardChanges | null;
  readonly haveChangesFailed: boolean;
}

interface ComparedWith {
  // A version of the same board. Null for the baseline that the server names.
  readonly before: string | null;
  // The states that look different since then. Null while nobody knows them.
  readonly changedIds: readonly string[] | null;
}

// Which states are new on the board since its baseline, and which are gone. After a publish, the comparison
// before stays until the new one is here.
export function useVersionChanges(
  stories: Stories | undefined,
  { before, changedIds }: ComparedWith,
): StateChanges {
  const { screens = [], version = null } = stories ?? {};
  const [read, setRead] = useState<BaselineRead>({ hasFailed: false, reading: null });

  useEffect(() => {
    let isLatest = true;

    if (version !== null) {
      startTransition(async () => {
        const reading = await readBaseline(version, before).catch(() => null);

        if (isLatest) {
          setRead({ hasFailed: reading === null, reading });
        }
      });
    }

    return (): void => {
      isLatest = false;
    };
  }, [before, version]);

  // The comparison of another board says nothing about this one.
  const isOfBoard = read.reading?.version.board === version?.board;

  return {
    changes:
      isOfBoard && read.reading !== null && read.reading.baseline !== null
        ? toBoardChanges(read.reading.screens, screens, changedIds ?? [])
        : null,
    haveChangesFailed: read.hasFailed,
  };
}
