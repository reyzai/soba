import type { JWTPayload } from 'jose';

import { runDurableObjectAlarm } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { PUBLISHED_BOARD } from '#server/published-board.ts';

import { ALICE, ALICES_BOARD, BOB, CI } from './access-token.ts';
import { openBoard } from './board-socket.ts';
import { createVersion, toBoardPath, uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const BAD_REQUEST = 400;
const MAX_BOARDS = 2000;
const LONGEST_BRANCH = 255;
const COMMIT = '3a59da2ea0c1d2e3f405162738495a6b7c8d9e0f';

// A page that sent no ping for this long left the board.
const FIVE_MINUTES_MS = 300_000;

const BOARD = z.strictObject(PUBLISHED_BOARD.shape);
const BOARDS = z.strictObject({ boards: z.array(BOARD) });

const ZOE = { custom: { name: 'Zoë Şahin' }, email: 'zoe@example.com', sub: 'a-zoe' };
const ZOES_BOARD = `live:${ZOE.sub}:0123456789abcdef`;
const ZOES_OTHER_BOARD = `live:${ZOE.sub}:fedcba9876543210`;

async function listBoards(claims: JWTPayload = BOB): Promise<z.infer<typeof BOARD>[]> {
  const response = await send(claims, '/api/boards');

  return BOARDS.parse(await response.json()).boards;
}

interface Publication {
  readonly board: string;
  readonly id: string;
  readonly title: string;
}

async function publishAsZoe({ board, id, title }: Publication): Promise<Response> {
  return send(ZOE, `${toBoardPath(board)}/versions/${id}/publish`, {
    body: JSON.stringify({ title }),
    method: 'POST',
  });
}

async function listBoardsInUse(): Promise<string[]> {
  const boards = await listBoards();

  return boards.filter(({ isInUse }) => isInUse).map(({ name }) => name);
}

afterEach(() => {
  vi.useRealTimers();
});

it('lists each board that has a published version, and the owner of a live board', async () => {
  await uploadVersion(CI, 'branch:main', { 'web/iframe.html': 'branch:main' });
  await uploadVersion(CI, 'branch:feat/new-menu', { 'web/iframe.html': 'branch' });
  await uploadVersion(ALICE, ALICES_BOARD, { 'web/iframe.html': 'live' });
  await uploadVersion(ZOE, ZOES_BOARD, { 'web/iframe.html': 'live' });
  await createVersion(CI, 'branch:unpublished', { 'web/iframe.html': 'unpublished' });

  const boards = await listBoards();

  expect(boards.map(({ name, owner, ownerId }) => [name, owner, ownerId])).toStrictEqual([
    ['branch:feat/new-menu', null, null],
    ['branch:main', null, null],
    [ALICES_BOARD, 'Alice Adams', ALICE.sub],
    [ZOES_BOARD, 'Zoë Şahin', ZOE.sub],
  ]);
});

it('lists the branch and the version of each live board of one person', async () => {
  const page = { 'web/iframe.html': 'menu' };
  const id = await uploadVersion(ZOE, ZOES_BOARD, page);

  await uploadVersion(ZOE, ZOES_OTHER_BOARD, page);
  await publishAsZoe({ board: ZOES_BOARD, id, title: 'feat/menü' });
  await publishAsZoe({ board: ZOES_OTHER_BOARD, id, title: 'feat/charts' });

  const boards = await listBoards();
  const own = boards.filter(({ owner }) => owner === ZOE.custom.name);

  expect(own.map(({ name, title, version }) => [name, title, version])).toStrictEqual([
    [ZOES_BOARD, 'feat/menü', id],
    [ZOES_OTHER_BOARD, 'feat/charts', id],
  ]);
});

it('tells the commit of a board that CI published, and none where nobody told one', async () => {
  const page = { 'web/iframe.html': 'commit' };
  const id = await uploadVersion(CI, 'branch:feat/commit', page);

  await uploadVersion(CI, 'branch:feat/no-commit', page);

  await send(CI, `${toBoardPath('branch:feat/commit')}/versions/${id}/publish`, {
    body: JSON.stringify({ commit: COMMIT }),
    method: 'POST',
  });

  const boards = await listBoards();
  const commits = new Map(boards.map(({ commit, name }) => [name, commit]));

  expect(commits.get('branch:feat/commit')).toBe(COMMIT);
  expect(commits.get('branch:feat/no-commit')).toBeNull();
});

it('refuses a title that is longer than a git branch', async () => {
  const board = `live:${ZOE.sub}:0000000000000000`;
  const { id } = await createVersion(ZOE, board, {});
  const response = await publishAsZoe({ board, id, title: 'a'.repeat(LONGEST_BRANCH + 1) });

  expect(response.status).toBe(BAD_REQUEST);
  expect(await response.json()).toStrictEqual({ error: 'INVALID_PUBLICATION' });

  const boards = await listBoards();

  expect(boards.map(({ name }) => name)).not.toContain(board);
});

it('tells which boards are in use', async () => {
  const board = env.BOARDS.getByName(ALICES_BOARD);

  await uploadVersion(ALICE, ALICES_BOARD, { 'web/iframe.html': 'live' });
  await uploadVersion(CI, 'branch:main', { 'web/iframe.html': 'main' });

  await openBoard(BOB, ALICES_BOARD);
  await runDurableObjectAlarm(board);

  expect(await listBoardsInUse()).toStrictEqual([ALICES_BOARD]);

  vi.useFakeTimers({ now: Date.now() + FIVE_MINUTES_MS, toFake: ['Date'] });
  await runDurableObjectAlarm(board);

  expect(await listBoardsInUse()).toStrictEqual([]);
});

it('lists 2,000 boards at most', async () => {
  // The test writes the entries itself, to save a publish of each board.
  await Promise.all(
    Array.from({ length: MAX_BOARDS + 1 }, async (_board, index) =>
      env.STORIES.put(`boards/branch:${String(index)}`, null),
    ),
  );

  expect(await listBoards()).toHaveLength(MAX_BOARDS);
});
