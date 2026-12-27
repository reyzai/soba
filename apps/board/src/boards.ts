import { z } from 'zod';

import type { PublishedBoard } from '#server/published-board.ts';

import { BRANCH_PREFIX, toBranchBoard } from '#server/branch-board.ts';
import { PUBLISHED_BOARD } from '#server/published-board.ts';

import { config } from './config.ts';

const BOARD_KEY = 'board';
const NOT_FOUND = 404;

// It opens first on a server. Without a server there is one board, from the files of this computer.
export const FIRST_BOARD = toBranchBoard(config.defaultBranch);

const BOARDS = z.object({ boards: z.array(PUBLISHED_BOARD) });

// Null where no server is: the address then gives nothing, or the page of the board. A server that fails
// gives an empty list, and its first board shows what is wrong.
export async function readBoards(): Promise<readonly PublishedBoard[] | null> {
  try {
    const response = await fetch('/api/boards');
    const type = response.headers.get('content-type') ?? '';

    if (!response.ok) {
      return response.status === NOT_FOUND ? null : [];
    }

    return type.startsWith('application/json') ? BOARDS.parse(await response.json()).boards : null;
  } catch {
    return [];
  }
}

// The first board of the settings, and then the boards from new to old.
export function toOrderedBoards(boards: readonly PublishedBoard[]): readonly PublishedBoard[] {
  const byTime = boards.toSorted((one, other) => other.publishedAt.localeCompare(one.publishedAt));

  return [
    ...byTime.filter(({ name }) => name === FIRST_BOARD),
    ...byTime.filter(({ name }) => name !== FIRST_BOARD),
  ];
}

// The name of the board in the address, also of one that ended, so no other one opens in its place.
// Without an address it is the first one of the settings, or any other one while that has no stories.
export function findOpenBoard(boards: readonly PublishedBoard[]): string {
  const [anyBoard] = toOrderedBoards(boards);

  return new URLSearchParams(location.search).get(BOARD_KEY) ?? anyBoard?.name ?? FIRST_BOARD;
}

// A live board of the time before each branch had its own has no title.
export function toBoardLabel({ name, owner, title }: PublishedBoard): string {
  return title ?? (owner === null ? name.replace(BRANCH_PREFIX, '') : 'Live board');
}

export function visitBoard(name: string): void {
  const address = new URL(location.href);

  address.searchParams.set(BOARD_KEY, name);
  location.assign(address);
}
