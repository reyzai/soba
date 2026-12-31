import type { JSX, ReactNode } from 'react';

import { startTransition, useEffect } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import type { BoardOwner } from './board-context.ts';
import type { ChangeFilter } from './change-filter.ts';
import type { BoardChanges } from './state-changes.ts';
import type { View } from './view.ts';

import { useAppRuns } from './agent-runs.ts';
import { BoardContext } from './board-context.ts';
import { useOpenedBoards } from './board-visits.ts';
import { NO_FILTER } from './change-filter.ts';
import { config } from './config.ts';
import { loadPeople } from './project-people.ts';
import { useProjectBoards } from './use-project-boards.ts';

interface BoardProviderProps {
  readonly boards: readonly PublishedBoard[];
  readonly changes: BoardChanges | null;
  readonly changeView: (change: Partial<View>) => void;
  // A project without a board has nothing to filter.
  readonly filter?: ChangeFilter;
  readonly haveChangesFailed: boolean;
  readonly children: ReactNode;
  readonly openBoard: string | undefined;
  readonly owner: BoardOwner | null;
  readonly resetView: () => void;
  readonly view: View;
}

export function BoardProvider(props: BoardProviderProps): JSX.Element {
  const { boards, changes, changeView, children, haveChangesFailed, openBoard, owner } = props;
  const { filter = NO_FILTER, resetView, view } = props;
  const openedBoards = useOpenedBoards(openBoard);
  const projectBoards = useProjectBoards(boards, openBoard);

  useAppRuns(openBoard);

  // The comments show who of the people does not come here any more.
  useEffect(() => {
    if (openBoard !== undefined) {
      startTransition(async () => loadPeople(openBoard));
    }
  }, [openBoard]);

  return (
    <BoardContext
      value={{
        changes,
        changeView,
        filter,
        haveChangesFailed,
        hasTexts: openBoard !== undefined && config.texts !== undefined,
        name: openBoard,
        openedBoards,
        owner,
        projectBoards,
        resetView,
        view,
      }}
    >
      {children}
    </BoardContext>
  );
}
