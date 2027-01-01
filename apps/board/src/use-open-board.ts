import { useState } from 'react';

import type { OpenBoard, VisitProblem } from './use-board-swap.ts';

import { findOpenBoard, loadBoard, toBoardAddress, toBoardLabel } from './boards.ts';
import { useAddressBoard } from './use-address-board.ts';
import { useAppView } from './use-app-view.ts';
import { useBoardSwap } from './use-board-swap.ts';

export interface FailedVisit {
  // The board as people read it. Null for one that the list does not have.
  readonly label: string | null;
  readonly problem: VisitProblem;
}

interface OpenBoardVisit {
  readonly closeFailedVisit: () => void;
  // The last visit that did not open its board, until the person reads it.
  readonly failedVisit: FailedVisit | null;
  readonly open: OpenBoard;
  readonly visitBoard: (name: string, threadId?: number) => void;
  // The board that opens now. Null while none does.
  readonly visitedBoard: string | null;
}

// Keeps the open board on the screen until the next one is here, and then swaps them with no load of the page.
export function useOpenBoard(first: OpenBoard, firstBoard: string | undefined): OpenBoardVisit {
  const [open, setOpen] = useState(first);
  const [failedVisit, setFailedVisit] = useState<FailedVisit | null>(null);
  const { startVisit, visitedBoard } = useBoardSwap(setOpen);

  function showFailedVisit(name: string, problem: VisitProblem): void {
    const board = open.boards.find((other) => other.name === name);

    setFailedVisit({ label: board === undefined ? null : toBoardLabel(board), problem });
  }

  const pushAddress = useAddressBoard({
    firstName: first.name,
    onChange: (name) => {
      // The address names the next board already, so the page has to follow it.
      startVisit(name, {
        load: () => {
          location.reload();
        },
        onFail: () => {
          location.reload();
        },
        onRead: () => undefined,
      });
    },
    readName: () => findOpenBoard(open.boards, firstBoard),
  });

  useAppView(open.name, (name, view) => {
    startVisit(name, {
      load: () => {
        location.assign(view);
      },
      onFail: (problem) => {
        showFailedVisit(name, problem);
      },
      onRead: () => {
        pushAddress(name, view);
      },
    });
  });

  return {
    closeFailedVisit: () => {
      setFailedVisit(null);
    },
    failedVisit,
    open,
    visitBoard: (name, threadId) => {
      startVisit(name, {
        load: () => {
          loadBoard(name, threadId);
        },
        onFail: (problem) => {
          showFailedVisit(name, problem);
        },
        onRead: () => {
          pushAddress(name, toBoardAddress(name, threadId));
        },
      });
    },
    visitedBoard,
  };
}
