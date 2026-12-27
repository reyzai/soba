import { startTransition, useEffect, useState } from 'react';

import type { Stories } from './screens.ts';
import type { BaselineReading, BoardChanges } from './state-changes.ts';

import { readBaseline, toBoardChanges } from './state-changes.ts';

interface BaselineRead {
  readonly hasFailed: boolean;
  // Null before the first one, and after a read that failed.
  readonly reading: BaselineReading | null;
}

interface StateChanges {
  // Null while nobody knows them.
  readonly changes: BoardChanges | null;
  readonly haveChangesFailed: boolean;
}

// Which states are new on the board since its baseline, and which are gone. After a publish, the comparison
// before stays until the new one is here.
export function useStateChanges(stories: Stories | undefined): StateChanges {
  const { screens = [], version = null } = stories ?? {};
  const [read, setRead] = useState<BaselineRead>({ hasFailed: false, reading: null });

  useEffect(() => {
    let isLatest = true;

    if (version !== null) {
      startTransition(async () => {
        const reading = await readBaseline(version).catch(() => null);

        if (isLatest) {
          setRead({ hasFailed: reading === null, reading });
        }
      });
    }

    return (): void => {
      isLatest = false;
    };
  }, [version]);

  return {
    changes: read.reading && toBoardChanges(read.reading, screens),
    haveChangesFailed: read.hasFailed,
  };
}
