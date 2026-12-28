import { Hono } from 'hono';

import type { AppEnv } from '#server/middleware.ts';
import type { PublishedBoard } from '#server/published-board.ts';

import { listBoards } from '#server/board-list.ts';
import { isLiveBoard } from '#server/live-board.ts';
import { readNewStateCounts } from '#server/new-states.ts';
import { readOpenThreadCounts } from '#server/open-thread-count.ts';

export const boardListApi = new Hono<AppEnv>();

// Four lists of R2 for all boards together. It wakes no board and reads no stories.
async function listCountedBoards(stories: R2Bucket): Promise<readonly PublishedBoard[]> {
  const [boards, newStateCounts, openThreadCounts] = await Promise.all([
    listBoards(stories),
    readNewStateCounts(stories),
    readOpenThreadCounts(stories),
  ]);

  return boards.map((board) => {
    const newStates = newStateCounts.get(board.name);

    return Object.assign(board, {
      // The count of a new version comes a moment after its publish.
      newStateCount: newStates?.version === board.version ? newStates.count : undefined,
      openCommentCount: openThreadCounts.get(board.name),
    });
  });
}

boardListApi.get('/', async (context) => {
  const { BOARDS, STORIES } = context.env;
  const boards = await listCountedBoards(STORIES);

  // An entry without a version is of the time before a live board kept its last use. Nobody publishes
  // to such a board again, so each list wakes it until it goes.
  const formerBoards = boards.filter(({ name, version }) => isLiveBoard(name) && version === null);

  context.executionCtx.waitUntil(
    Promise.all(formerBoards.map(async ({ name }) => BOARDS.getByName(name).startRetention())),
  );

  return context.json({ boards });
});
