import type { Identity, Requester } from '#server/identity.ts';

import { isLiveBoard, isOwnLiveBoard } from '#server/live-board.ts';

// A person publishes to their own live boards alone, and deletes them. CI does both with every other board.
export function canChangeBoard(identity: Identity, boardName: string): boolean {
  if (identity.kind === 'ci') {
    return !isLiveBoard(boardName);
  }

  return isOwnLiveBoard(identity.person.id, boardName);
}

// The comments on a person's live board are for people alone.
export function canUseThreads(identity: Requester, boardName: string): boolean {
  return identity.kind === 'person' || !isLiveBoard(boardName);
}
