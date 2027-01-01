import type { JWTPayload } from 'jose';

import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';

import { ALICE, ALICES_BOARD, BOB, CI } from './access-token.ts';
import { openBoard } from './board-socket.ts';
import { openThread } from './thread-request.ts';
import {
  createVersion,
  publishVersion,
  requireOk,
  toBoardPath,
  toHash,
  toStoryUrl,
  uploadFile,
  uploadVersion,
} from './upload.ts';
import { send } from './worker-request.ts';

const NO_CONTENT = 204;
const FORBIDDEN = 403;
const NOT_FOUND = 404;

// The private range of WebSocket close codes, after HTTP 410 Gone.
const GONE = 4410;

const MERGED = 'branch:merged';

afterEach(() => {
  vi.restoreAllMocks();
});

async function deleteBoard(claims: JWTPayload, board: string): Promise<Response> {
  return send(claims, toBoardPath(board), { method: 'DELETE' });
}

it('deletes the board of a branch with its files, and starts anew after it', async () => {
  const id = await uploadVersion(CI, MERGED, { 'a.html': 'one' });
  const response = await deleteBoard(CI, MERGED);

  expect(response.status).toBe(NO_CONTENT);

  const file = await send(ALICE, toStoryUrl(MERGED, id, 'a.html'));
  const list = await send(ALICE, '/api/boards');
  const stored = await env.STORIES.list({ prefix: `files/${MERGED}/` });
  const next = await createVersion(CI, MERGED, { 'a.html': 'one' });

  expect(file.status).toBe(NOT_FOUND);
  expect(await list.json()).toStrictEqual({ boards: [] });
  expect(stored.objects).toStrictEqual([]);
  expect(next.missing).toStrictEqual([toHash('one')]);
});

it.each([
  ['a publish and then its deletion', 'branch:published-first', [publishVersion, deleteBoard]],
  ['its deletion and then a publish', 'branch:deleted-first', [deleteBoard, publishVersion]],
])('lists no deleted board after %s at the same time', async (_title, board, requests) => {
  const { id } = await createVersion(CI, board, { 'a.html': 'one' });

  await uploadFile(CI, board, 'one');
  await Promise.all(requests.map(async (request) => request(CI, board, id)));

  const { version } = await openBoard(ALICE, board);
  const list = await send(ALICE, '/api/boards');

  expect(version).toBeNull();
  expect(await list.json()).toStrictEqual({ boards: [] });
});

it('closes the open pages for good', async () => {
  const { socket } = await openBoard(ALICE, 'branch:closed');

  await deleteBoard(CI, 'branch:closed');

  expect(await socket.waitForClose()).toBe(GONE);
});

it('lets a person delete their own live board', async () => {
  await uploadVersion(ALICE, ALICES_BOARD, { 'a.html': 'one' });

  const response = await deleteBoard(ALICE, ALICES_BOARD);
  const list = await send(ALICE, '/api/boards');

  expect(response.status).toBe(NO_CONTENT);
  expect(await list.json()).toStrictEqual({ boards: [] });
});

it('lets a person delete their live board from before each branch had its own', async () => {
  const response = await deleteBoard(ALICE, `live:${ALICE.sub}`);

  expect(response.status).toBe(NO_CONTENT);
});

it('answers the same for a board that is gone already', async () => {
  const response = await deleteBoard(CI, 'branch:gone');

  expect(response.status).toBe(NO_CONTENT);
});

// A deletion can break off after each step. A board that no list shows would keep its comments for ever.
it('takes the board out of the list as the last step', async () => {
  const board = 'branch:listed-last';

  await openThread(board);

  const removal = vi.spyOn(env.STORIES, 'delete');

  await requireOk(await deleteBoard(CI, board));

  const [last] = removal.mock.calls
    .map(([key]) => key)
    .filter((key) => String(key).endsWith(board))
    .slice(-1);

  expect(last).toBe(`boards/${board}`);
});

it.each([
  ['a person the board of a branch', ALICE, MERGED],
  ['a person the live board of another person', BOB, ALICES_BOARD],
  ['CI a live board', CI, ALICES_BOARD],
])('refuses %s', async (_title, claims, board) => {
  const response = await deleteBoard(claims, board);

  expect(response.status).toBe(FORBIDDEN);
});
