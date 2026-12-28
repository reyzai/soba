import { createContext, use } from 'react';

import type { BoardChanges } from './state-changes.ts';
import type { View } from './view.ts';

// The person whose live board it is.
export interface BoardOwner {
  readonly id: string;
  readonly name: string;
}

interface BoardContextValue {
  // Nothing while the comparison is unknown.
  readonly changes: BoardChanges | null;
  readonly changeView: (change: Partial<View>) => void;
  readonly haveChangesFailed: boolean;
  // Whether a person can change the texts of the pages here.
  readonly hasTexts: boolean;
  // The board of the server. The board of a computer has none.
  readonly name: string | undefined;
  // Nobody owns the board of a branch.
  readonly owner: BoardOwner | null;
  // Forgets what the person chose, and shows the view of a first visit.
  readonly resetView: () => void;
  readonly view: View;
}

export const BoardContext = createContext<BoardContextValue | undefined>(undefined);

export function useBoard(): BoardContextValue {
  const board = use(BoardContext);

  if (board === undefined) {
    throw new Error('Only a part of the board can read the board.');
  }

  return board;
}
