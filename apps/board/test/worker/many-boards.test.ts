import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { z } from 'zod';

import { BOB } from './access-token.ts';
import { send } from './worker-request.ts';

const MAX_BOARDS = 2000;

const BOARDS = z.object({ boards: z.array(z.unknown()) });

// R2 takes one entry at a time, so this takes seconds on a busy computer. It is no part of what the test
// times. The file writes the entries itself, to save a publish of each board.
await Promise.all(
  Array.from({ length: MAX_BOARDS + 1 }, async (_board, index) =>
    env.STORIES.put(`boards/branch:${String(index)}`, null),
  ),
);

it('lists 2,000 boards at most', async () => {
  const response = await send(BOB, '/api/boards');

  expect(BOARDS.parse(await response.json()).boards).toHaveLength(MAX_BOARDS);
});
