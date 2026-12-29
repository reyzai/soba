import { z } from 'zod';

import type { PublishedBoard } from '#server/published-board.ts';

import { BRANCH_PREFIX, toBranchBoard } from '#server/branch-board.ts';
import { dropProjectId, findProjectId } from '#server/project-board.ts';
import { PUBLISHED_BOARD } from '#server/published-board.ts';

import { toThreadHash } from './comment-address.ts';
import { config } from './config.ts';

const BOARD_KEY = 'board';
const NOT_FOUND = 404;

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

// The board of the default branch, which opens first in its project.
export function isFirstBoard(name: string): boolean {
  return dropProjectId(name) === toBranchBoard(config.defaultBranch);
}

// The first board, and then the others from new to old.
export function toOrderedBoards(boards: readonly PublishedBoard[]): readonly PublishedBoard[] {
  const byTime = boards.toSorted((one, other) => other.publishedAt.localeCompare(one.publishedAt));

  return [
    ...byTime.filter(({ name }) => isFirstBoard(name)),
    ...byTime.filter(({ name }) => !isFirstBoard(name)),
  ];
}

// The boards of the same project as another board.
export function findSiblingBoards(
  boards: readonly PublishedBoard[],
  boardName: string,
): readonly PublishedBoard[] {
  return boards.filter(({ name }) => findProjectId(name) === findProjectId(boardName));
}

export function readBoardInAddress(address: Location | URL = location): string | null {
  return new URLSearchParams(address.search).get(BOARD_KEY);
}

export function toBoardSearch(name: string): string {
  return `?${new URLSearchParams({ [BOARD_KEY]: name }).toString()}`;
}

// The first board of a project, or its newest one while the default branch has none.
export function findBoardToOpen(
  boards: readonly PublishedBoard[],
  firstBoard: string,
): string | undefined {
  const siblings = findSiblingBoards(boards, firstBoard);

  return (siblings.find(({ name }) => name === firstBoard) ?? toOrderedBoards(siblings)[0])?.name;
}

// The name of the board in the address, also of one that ended, so no other one opens in its place.
export function findOpenBoard(
  boards: readonly PublishedBoard[],
  firstBoard = toBranchBoard(config.defaultBranch),
): string {
  return readBoardInAddress() ?? findBoardToOpen(boards, firstBoard) ?? firstBoard;
}

// A live board of the time before each branch had its own has no title.
export function toBoardLabel({ name, owner, title }: PublishedBoard): string {
  return title ?? (owner === null ? dropProjectId(name).replace(BRANCH_PREFIX, '') : 'Live board');
}

// The same page and state on another board, or the thread there.
export function toBoardAddress(name: string, threadId?: number): string {
  const address = new URL(location.href);

  address.searchParams.set(BOARD_KEY, name);

  if (threadId !== undefined) {
    address.hash = toThreadHash(threadId);
  }

  return address.href;
}

export function loadBoard(name: string, threadId?: number): void {
  location.assign(toBoardAddress(name, threadId));
}
