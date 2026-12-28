import { useState } from 'react';

import type { Screen } from './screens.ts';

import { useBoard } from './board-context.ts';
import { isFirstBoard } from './boards.ts';
import { pickChangedScreens } from './state-changes.ts';

interface StateChangeFilter {
  readonly isChangedOnly: boolean;
  readonly setIsChangedOnly: (isChangedOnly: boolean) => void;
  // All screens, or the new and removed states alone.
  readonly shownScreens: readonly Screen[];
}

export function useStateChangeFilter(screens: readonly Screen[]): StateChangeFilter {
  const { changes, name, openedBoards } = useBoard();

  // A person comes to a branch for what is new on it, so the first visit starts there.
  const [isChangedOnly, setIsChangedOnly] = useState(
    () => name !== undefined && !isFirstBoard(name) && !openedBoards.has(name),
  );

  // A new version of the board can take the last change away, and the filter with it.
  const isShown = isChangedOnly && changes !== null && changes.states.size > 0;

  return {
    isChangedOnly: isShown,
    setIsChangedOnly,
    shownScreens: isShown ? pickChangedScreens(screens, changes) : screens,
  };
}
