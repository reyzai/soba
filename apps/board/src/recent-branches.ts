import type { PublishedBoard } from '#server/published-board.ts';

import { isFirstBoard, toOrderedBoards } from './boards.ts';

const MAX_ROWS = 3;
const MS_PER_DAY = 86_400_000;
const RECENT_DAYS = 14;
const RECENT_MS = RECENT_DAYS * MS_PER_DAY;

// The board of every branch but the default one, from new to old.
export function listBranches(boards: readonly PublishedBoard[]): readonly PublishedBoard[] {
  return toOrderedBoards(boards).filter(({ name }) => !isFirstBoard(name));
}

function isRecent({ isInUse, publishedAt }: PublishedBoard): boolean {
  return isInUse || Date.now() - Date.parse(publishedAt) < RECENT_MS;
}

// The rows of the sidebar. The open branch is always one of them, and it takes the last place when it is old.
export function pickRecentBranches(
  branches: readonly PublishedBoard[],
  openBoard: string | undefined,
): readonly PublishedBoard[] {
  const recent = branches.filter((branch) => isRecent(branch)).slice(0, MAX_ROWS);
  const open = branches.find(({ name }) => name === openBoard);

  return open === undefined || recent.includes(open)
    ? recent
    : [...recent.slice(0, MAX_ROWS - 1), open];
}
