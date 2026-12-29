import type { PublishedBoard } from '#server/published-board.ts';

import { isFirstBoard } from './boards.ts';

const MS_PER_DAY = 86_400_000;
const RECENT_DAYS = 14;
const RECENT_MS = RECENT_DAYS * MS_PER_DAY;

interface Visitor {
  readonly myId: string | undefined;
  readonly openBoard: string | undefined;
  readonly openedBoards: ReadonlySet<string>;
}

function isRecent({ isInUse, publishedAt }: PublishedBoard): boolean {
  return isInUse || Date.now() - Date.parse(publishedAt) < RECENT_MS;
}

// The new work of the others: the branches of the last 14 days that this person did not open yet.
export function listUnopenedBranches(
  boards: readonly PublishedBoard[],
  { myId, openBoard, openedBoards }: Visitor,
): ReadonlySet<string> {
  const unopened = boards.filter(
    (board) =>
      !isFirstBoard(board.name) &&
      board.name !== openBoard &&
      board.ownerId !== (myId ?? '') &&
      !openedBoards.has(board.name) &&
      isRecent(board),
  );

  return new Set(unopened.map(({ name }) => name));
}
