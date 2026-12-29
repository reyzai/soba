import { useEffect, useEffectEvent } from 'react';

import { findProjectId } from '#server/project-board.ts';

import { readBoardInAddress } from './boards.ts';

declare global {
  interface WindowEventMap {
    // The Mac app asks for a view, after a press on a link or a notification.
    'open-view': CustomEvent<string>;
  }
}

// Shows a view that the app asks for with no load of the page. The app loads the page for a view of another project,
// because the sidebar and the header are of the open one.
export function useAppView(
  openBoard: string,
  visitView: (board: string, view: string) => void,
): void {
  const takeView = useEffectEvent((event: CustomEvent<string>) => {
    const view = new URL(event.detail);
    const board = readBoardInAddress(view);

    if (board === null || findProjectId(board) !== findProjectId(openBoard)) {
      return;
    }

    event.preventDefault();

    if (board === openBoard) {
      location.hash = view.hash;
    } else {
      visitView(board, view.href);
    }
  });

  useEffect(() => {
    const untilUnmount = new AbortController();

    globalThis.addEventListener('open-view', takeView, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, []);
}
