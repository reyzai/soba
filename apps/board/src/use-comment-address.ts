import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';

import type { Stories } from './screens.ts';

import { readThreadInAddress, toHashWithoutThread } from './comment-address.ts';
import { hasState } from './has-state.ts';
import { openCommentList } from './open-comment-list.ts';
import { openPin, toPinName } from './open-comment.ts';
import { toPlaceHref } from './place.ts';
import { room } from './room.ts';
import { readThreads, useAreThreadsRead } from './threads.ts';
import { subscribeToHash } from './use-place.ts';

// Opens the thread that the address names, once the board has its pages and its threads.
export function useCommentAddress(stories: Stories | undefined): void {
  const { screens = [], version = null } = stories ?? {};
  const threadId = useSyncExternalStore(subscribeToHash, readThreadInAddress);
  const areThreadsRead = useAreThreadsRead();
  const roomBoard = useSyncExternalStore(room.subscribe, () => room.board);
  // During a switch, the threads of the next board can arrive while the pages of the last one still show. The board
  // of a computer has no version.
  const areOwnPages = version === null || version.board === roomBoard;
  const canOpen = areThreadsRead && areOwnPages && screens.length > 0;

  const openThread = useEffectEvent((id: number) => {
    const place = readThreads().get(id)?.place ?? null;
    const isOnCanvas = place !== null && hasState(screens, place);

    // The Back button goes to where the person was before, and never opens the thread again.
    location.replace(
      isOnCanvas ? toPlaceHref({ ...place, flow: null, sideBySide: null }) : toHashWithoutThread(),
    );

    openPin(toPinName(id));

    // The list shows a thread without a page, and tells of one that is gone.
    if (!isOnCanvas) {
      openCommentList();
    }
  });

  useEffect(() => {
    if (threadId !== null && canOpen) {
      openThread(threadId);
    }
  }, [canOpen, threadId]);
}
