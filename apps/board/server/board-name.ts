import { z } from 'zod';

import type { Identity } from '#server/identity.ts';

import { isLiveBoard, isOwnLiveBoard } from '#server/live-board.ts';

const MAX_LENGTH = 255;

// `branch:<git branch>` for the board of CI, or `live:<person ID>:<hash of the git branch>` for the
// live board of one person. The name of a live board stands in addresses, and the logs keep those. So
// it holds no email, no name of a person and no name of a branch. A board of an earlier time has no
// hash. People can open it, and nobody publishes to it. No git branch holds a line break or a `\`, and
// an address with an encoded `\` runs no service worker.
export const BOARD_NAME = z
  .string()
  .max(MAX_LENGTH)
  .regex(/^(?:branch:[^\\\p{Cc}\p{Zl}\p{Zp}]+|live:[\w-]+(?::[\da-f]{16})?)$/u);

// A person publishes to their own live boards alone. CI publishes to every other board.
export function canPublish(identity: Identity, boardName: string): boolean {
  if (identity.kind === 'ci') {
    return !isLiveBoard(boardName);
  }

  return isOwnLiveBoard(identity.person.id, boardName);
}

// The comments on a person's live board are for people alone.
export function canUseThreads(identity: Identity, boardName: string): boolean {
  return identity.kind === 'person' || !isLiveBoard(boardName);
}

// CI deletes the board of a branch that is merged or closed.
export function canDelete(identity: Identity, boardName: string): boolean {
  return identity.kind === 'ci' && !isLiveBoard(boardName);
}
