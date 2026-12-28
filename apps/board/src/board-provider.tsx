import type { JSX, ReactNode } from 'react';

import type { BoardOwner } from './board-context.ts';
import type { BoardChanges } from './state-changes.ts';
import type { View } from './view.ts';

import { BoardContext } from './board-context.ts';
import { config } from './config.ts';

interface BoardProviderProps {
  readonly changes: BoardChanges | null;
  readonly changeView: (change: Partial<View>) => void;
  readonly haveChangesFailed: boolean;
  readonly children: ReactNode;
  readonly openBoard: string | undefined;
  readonly owner: BoardOwner | null;
  readonly resetView: () => void;
  readonly view: View;
}

export function BoardProvider(props: BoardProviderProps): JSX.Element {
  const { changes, changeView, children, haveChangesFailed, openBoard, owner } = props;
  const { resetView, view } = props;

  return (
    <BoardContext
      value={{
        changes,
        changeView,
        haveChangesFailed,
        hasTexts: openBoard !== undefined && config.texts !== undefined,
        name: openBoard,
        owner,
        resetView,
        view,
      }}
    >
      {children}
    </BoardContext>
  );
}
