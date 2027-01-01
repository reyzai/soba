import { z } from 'zod';

import type { PublishedBoard } from '#server/published-board.ts';

import { PUBLISHED_BOARD } from '#server/published-board.ts';

import type { BoardServer } from './open-board.ts';
import type { ServerClientOptions } from './server-client.ts';

import { openLiveBoard } from './open-board.ts';
import { ServerClient } from './server-client.ts';

const BOARD_LIST = z.object({ boards: z.array(PUBLISHED_BOARD) });

export async function readBoardList(
  options: ServerClientOptions,
): Promise<ReadonlyMap<string, PublishedBoard>> {
  const { boards } = await new ServerClient(options).readJson('/api/boards', BOARD_LIST);

  return new Map(boards.map((board) => [board.name, board]));
}

// Deletes the boards of the person for these branches, also when Git has the branch no more.
export async function deleteLiveBoards(
  server: BoardServer,
  branches: readonly string[],
): Promise<void> {
  const boards = await Promise.all(
    [...new Set(branches)].map(async (branch) => ({
      board: await openLiveBoard(server, branch),
      branch,
    })),
  );

  const [first] = boards;

  if (first === undefined) {
    return;
  }

  const list = await readBoardList({ address: server.address, headers: first.board.headers });
  const missing = boards.filter(({ board }) => !list.has(board.name));

  // The server answers the same for a board that it never had, so a wrong name would look right.
  if (missing.length > 0) {
    throw new Error(
      `You have no live board of ${missing.map(({ branch }) => branch).join(', ')}. Nothing is deleted.`,
    );
  }

  await Promise.all(
    boards.map(async ({ board, branch }) => {
      await board.server.deleteBoard();
      process.stderr.write(`Deleted your board of ${branch}.\n`);
    }),
  );
}
