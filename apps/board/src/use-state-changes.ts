import { useState } from 'react';

import type { ChangeFilter } from './change-filter.ts';
import type { ChangeScope } from './change-scope.ts';
import type { Stories } from './screens.ts';
import type { StateChanges } from './use-version-changes.ts';

import { useOpenedBoards } from './board-visits.ts';
import { isFirstBoard } from './boards.ts';
import { useLocalChanges } from './use-local-changes.ts';
import { useSeenVersion } from './use-seen-version.ts';
import { useVersionChanges } from './use-version-changes.ts';

interface FilteredChanges extends StateChanges {
  readonly filter: ChangeFilter;
}

// The scope that a person picked for one board.
interface PickedScope {
  readonly board: string | undefined;
  readonly scope: ChangeScope | null;
}

// Which states are new, changed or gone, and since when. The board of a computer looks at its commits and its pages.
// A board of a server knows only its versions.
export function useStateChanges(
  stories: Stories | undefined,
  openBoard: string | undefined,
): FilteredChanges {
  const openedBoards = useOpenedBoards(openBoard);
  const earlier = useSeenVersion(stories?.version ?? null);

  // A person comes to a branch for what is new on it, so the first visit starts there.
  const firstScope =
    openBoard !== undefined && !isFirstBoard(openBoard) && !openedBoards.has(openBoard)
      ? 'branch'
      : null;

  const [picked, setPicked] = useState<PickedScope>({ board: openBoard, scope: firstScope });

  if (picked.board !== openBoard) {
    setPicked({ board: openBoard, scope: firstScope });
  }

  const { scope } = picked;
  const local = useLocalChanges(stories, openBoard === undefined);
  const published = useVersionChanges(stories, scope === 'visit' ? earlier : null);

  if (openBoard === undefined) {
    return local;
  }

  const hasBaseline = (published.changes?.states.size ?? 0) > 0;

  const scopes: readonly ChangeScope[] = [
    ...(hasBaseline || scope === 'visit' ? ['branch' as const] : []),
    ...(earlier === null ? [] : ['visit' as const]),
  ];

  return {
    ...published,
    filter: {
      // A new version of the board can take the last change away, and the filter with it.
      scope: scope !== null && scopes.includes(scope) ? scope : null,
      scopes,
      setScope: (next) => {
        setPicked({ board: openBoard, scope: next });
      },
      status: null,
    },
  };
}
