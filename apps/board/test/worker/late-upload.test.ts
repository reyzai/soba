import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';

import { CI } from './access-token.ts';
import { createVersion, publishVersion, toBoardPath, toHash } from './upload.ts';
import { send } from './worker-request.ts';

const CONFLICT = 409;

const TEXT = 'one';
const HASH = toHash(TEXT);
const FILES = { 'a.html': TEXT };

// No request can wait between the store and the board, so each test takes the steps of the Worker.
it('keeps no file of an upload that ends after the deletion of its board', async () => {
  const board = 'branch:deleted-during-upload';
  const stub = env.BOARDS.getByName(board);

  await createVersion(CI, board, FILES);

  const { generation = '', key = '' } = (await stub.startUpload(HASH)) ?? {};

  await send(CI, toBoardPath(board), { method: 'DELETE' });
  await env.STORIES.put(key, TEXT);

  const outcome = await stub.completeUpload(HASH, generation);

  expect(outcome).toBe('unknown-file');
  expect(await env.STORIES.head(key)).toBeNull();
});

it('publishes no version whose file went while its upload ended', async () => {
  const board = 'branch:deleted-after-upload';
  const stub = env.BOARDS.getByName(board);

  await createVersion(CI, board, FILES);

  const { generation = '', key = '' } = (await stub.startUpload(HASH)) ?? {};

  await env.STORIES.put(key, TEXT);
  await send(CI, toBoardPath(board), { method: 'DELETE' });

  const { id } = await createVersion(CI, board, FILES);

  await stub.completeUpload(HASH, generation);

  const response = await publishVersion(CI, board, id);

  expect(response.status).toBe(CONFLICT);
});
