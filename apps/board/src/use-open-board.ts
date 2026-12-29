import { startTransition, useEffect, useEffectEvent, useOptimistic, useRef, useState } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import type { Stories } from './screens.ts';
import type { WatchStories } from './use-stories.ts';

import { findOpenBoard, loadBoard, readBoards, toBoardAddress } from './boards.ts';
import { hasDraft } from './drafts.ts';
import { closeOpenPin } from './open-comment.ts';
import { closeText, hasTextDraft } from './open-text.ts';
import { room } from './room.ts';
import { clearThreads } from './threads.ts';
import { useAppView } from './use-app-view.ts';
import { readVersionStories, watchVersions } from './version-stories.ts';

interface OpenBoard {
  // The boards of all projects.
  readonly boards: readonly PublishedBoard[];
  readonly name: string;
  readonly watchStories: WatchStories;
}

interface ReadBoard {
  readonly boards: readonly PublishedBoard[];
  readonly stories: Stories;
}

interface OpenBoardVisit {
  readonly open: OpenBoard;
  readonly visitBoard: (name: string, threadId?: number) => void;
  // The board that opens now. Null while none does.
  readonly visitedBoard: string | null;
}

// Null for a board that cannot take the place of the open one. A load of the page then says what is wrong, and the
// browser asks first when a text would be lost.
async function readBoard(name: string): Promise<ReadBoard | null> {
  if (room.state.connection !== 'open') {
    return null;
  }

  const boards = (await readBoards()) ?? [];
  const version = boards.find((board) => board.name === name)?.version ?? null;

  if (version === null) {
    return null;
  }

  const stories = await readVersionStories({ board: name, build: 0, version }).catch(() => null);

  return stories === null || stories.screens.length === 0 ? null : { boards, stories };
}

// Keeps the open board on the screen until the next one is here, and then swaps them with no load of the page.
export function useOpenBoard(first: OpenBoard, firstBoard: string | undefined): OpenBoardVisit {
  const [open, setOpen] = useState(first);
  const [visitedBoard, setVisitedBoard] = useOptimistic<string | null>(null);
  const lastVisit = useRef(0);

  function startVisit(name: string, onRead: () => void, onMiss: () => void): void {
    lastVisit.current += 1;

    const visit = lastVisit.current;

    startTransition(async () => {
      setVisitedBoard(name);

      const read = await readBoard(name);

      // The person picked another board meanwhile.
      if (visit !== lastVisit.current) {
        return;
      }

      if (read === null || hasDraft() || hasTextDraft()) {
        onMiss();

        return;
      }

      closeOpenPin();
      closeText();
      onRead();
      clearThreads();
      room.join(name);

      // Another transition of the page can wait for its server, and one in here would wait with it.
      setOpen({ boards: read.boards, name, watchStories: watchVersions(name, read.stories) });
    });
  }

  // The Back button changes the address before the page hears of it.
  const followAddress = useEffectEvent(() => {
    const name = findOpenBoard(open.boards, firstBoard);

    if (name !== (visitedBoard ?? open.name)) {
      startVisit(
        name,
        () => undefined,
        () => {
          location.reload();
        },
      );
    }
  });

  useEffect(() => {
    function onPopState(): void {
      followAddress();
    }

    globalThis.addEventListener('popstate', onPopState);

    return (): void => {
      globalThis.removeEventListener('popstate', onPopState);
    };
  }, []);

  useAppView(open.name, (name, view) => {
    startVisit(
      name,
      () => {
        history.pushState(null, '', view);
      },
      () => {
        location.assign(view);
      },
    );
  });

  return {
    open,
    visitBoard: (name, threadId) => {
      startVisit(
        name,
        () => {
          history.pushState(null, '', toBoardAddress(name, threadId));
        },
        () => {
          loadBoard(name, threadId);
        },
      );
    },
    visitedBoard,
  };
}
