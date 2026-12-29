import { createContext, use } from 'react';

import { loadBoard } from './boards.ts';

interface BoardVisit {
  // Opens the thread there too, when the ID of one comes with it.
  readonly visitBoard: (name: string, threadId?: number) => void;
  // The board that opens now. Null while none does.
  readonly visitedBoard: string | null;
}

// Outside the page of a server, a board opens with a load of the page.
export const BoardVisitContext = createContext<BoardVisit>({
  visitBoard: loadBoard,
  visitedBoard: null,
});

export function useBoardVisit(): BoardVisit {
  return use(BoardVisitContext);
}
