import { startTransition, useOptimistic, useRef } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import type { Connection } from './room-state.ts';
import type { Stories } from './screens.ts';
import type { WatchStories } from './use-stories.ts';

import { readBoards } from './boards.ts';
import { hasDraft } from './drafts.ts';
import { closeOpenPin } from './open-comment.ts';
import { closeText, hasTextDraft } from './open-text.ts';
import { room } from './room.ts';
import { clearThreads } from './threads.ts';
import { readVersionStories, watchVersions } from './version-stories.ts';

export interface OpenBoard {
  // The boards of all projects.
  readonly boards: readonly PublishedBoard[];
  readonly name: string;
  readonly watchStories: WatchStories;
}

// Why the picked board did not open: it has no pages any more, or the server did not give them.
export type VisitProblem = 'gone' | 'unreachable';

type BoardReading =
  | { readonly boards: readonly PublishedBoard[]; readonly stories: Stories }
  | { readonly problem: VisitProblem };

// Only a load of the page brings back a session that ended, or the page of a newer server.
const ENDED_CONNECTIONS: ReadonlySet<Connection> = new Set(['alone', 'outdated', 'signed-out']);

async function readBoard(name: string): Promise<BoardReading> {
  const boards = (await readBoards()) ?? [];

  // A server that fails gives an empty list.
  if (boards.length === 0) {
    return { problem: 'unreachable' };
  }

  const version = boards.find((board) => board.name === name)?.version ?? null;

  if (version === null) {
    return { problem: 'gone' };
  }

  const stories = await readVersionStories({ board: name, build: 0, version }).catch(() => null);

  return stories === null || stories.screens.length === 0
    ? { problem: 'unreachable' }
    : { boards, stories };
}

interface VisitSteps {
  // Loads the page in place of a swap.
  readonly load: () => void;
  readonly onFail: (problem: VisitProblem) => void;
  // The next board is here, and the open one is still on the screen.
  readonly onRead: () => void;
}

interface BoardSwap {
  readonly startVisit: (name: string, steps: VisitSteps) => void;
  // The board that opens now. Null while none does.
  readonly visitedBoard: string | null;
}

// Reads the next board while the open one stays on the screen, and then hands it over.
export function useBoardSwap(onOpen: (board: OpenBoard) => void): BoardSwap {
  const [visitedBoard, setVisitedBoard] = useOptimistic<string | null>(null);
  const lastVisit = useRef(0);

  function startVisit(name: string, { load, onFail, onRead }: VisitSteps): void {
    lastVisit.current += 1;

    const visit = lastVisit.current;

    startTransition(async () => {
      setVisitedBoard(name);

      if (ENDED_CONNECTIONS.has(room.state.connection)) {
        load();

        return;
      }

      const read = await readBoard(name);

      // The person picked another board meanwhile.
      if (visit !== lastVisit.current) {
        return;
      }

      if ('problem' in read) {
        onFail(read.problem);

        return;
      }

      // The browser asks first when a text would be lost.
      if (hasDraft() || hasTextDraft()) {
        load();

        return;
      }

      closeOpenPin();
      closeText();
      onRead();
      clearThreads();
      room.join(name);

      // Another transition of the page can wait for its server, and one in here would wait with it.
      onOpen({ boards: read.boards, name, watchStories: watchVersions(name, read.stories) });
    });
  }

  return { startVisit, visitedBoard };
}
