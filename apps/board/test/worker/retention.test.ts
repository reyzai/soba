import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';

import { ALICE, ALICES_BOARD, BOB, BOBS_BOARD, CI } from './access-token.ts';
import { openBoard } from './board-socket.ts';
import { createVersion, publishVersion, toHash, toStoryUrl, uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const OK = 200;
const NOT_FOUND = 404;

const MS_PER_DAY = 86_400_000;

const LIFETIME_DAYS = 30;

// R2 takes a key of 1,024 bytes at most.
const TOO_LONG_KEY = 2000;

const UNUSED_BOARD = `live:${ALICE.sub}:fedcba9876543210`;
const LONG_VISIT_BOARD = `live:${ALICE.sub}:00000000000000aa`;

// A live board of the time before each branch had its own.
const FORMER_BOARD = `live:${ALICE.sub}`;

afterEach(() => {
  vi.useRealTimers();
});

async function passDays(board: string, days: number): Promise<void> {
  vi.useFakeTimers({ now: Date.now() + days * MS_PER_DAY, toFake: ['Date'] });
  await runDurableObjectAlarm(env.BOARDS.getByName(board));
}

async function readStatus(board: string, versionId: string, file: string): Promise<number> {
  const response = await send(ALICE, toStoryUrl(board, versionId, file));

  await response.arrayBuffer();

  return response.status;
}

it('deletes an old version of a live board after 30 days, and the files that only it used', async () => {
  const first = await uploadVersion(ALICE, ALICES_BOARD, { 'a.html': 'old', 'b.js': 'shared' });

  await passDays(ALICES_BOARD, LIFETIME_DAYS - 1);

  const second = await uploadVersion(ALICE, ALICES_BOARD, { 'a.html': 'new', 'b.js': 'shared' });

  await passDays(ALICES_BOARD, LIFETIME_DAYS - 1);

  expect(await readStatus(ALICES_BOARD, first, 'a.html')).toBe(OK);

  await openBoard(BOB, ALICES_BOARD);
  await passDays(ALICES_BOARD, 2);

  expect(await readStatus(ALICES_BOARD, first, 'a.html')).toBe(NOT_FOUND);
  expect(await readStatus(ALICES_BOARD, second, 'a.html')).toBe(OK);
  expect(await readStatus(ALICES_BOARD, second, 'b.js')).toBe(OK);

  const third = await createVersion(ALICE, ALICES_BOARD, { 'a.html': 'old', 'b.js': 'shared' });

  expect(third.missing).toStrictEqual([toHash('old')]);
});

it('keeps an old version that takes the board again', async () => {
  const first = await uploadVersion(BOB, BOBS_BOARD, { 'a.html': 'one' });

  await uploadVersion(BOB, BOBS_BOARD, { 'a.html': 'two' });
  await uploadVersion(BOB, BOBS_BOARD, { 'a.html': 'one' });
  await passDays(BOBS_BOARD, LIFETIME_DAYS - 1);
  await openBoard(BOB, BOBS_BOARD);
  await passDays(BOBS_BOARD, 2);

  expect(await readStatus(BOBS_BOARD, first, 'a.html')).toBe(OK);
});

it('deletes an old version of a branch after 30 days, and never the current one', async () => {
  const board = 'branch:main';
  const first = await uploadVersion(CI, board, { 'a.html': 'one' });
  const second = await uploadVersion(CI, board, { 'a.html': 'two' });

  await passDays(board, LIFETIME_DAYS + 1);

  expect(await readStatus(board, first, 'a.html')).toBe(NOT_FOUND);
  expect(await readStatus(board, second, 'a.html')).toBe(OK);
});

it('forgets an upload that nobody published within a day', async () => {
  const { id } = await createVersion(CI, 'branch:abandoned', { 'a.html': 'one' });

  await passDays('branch:abandoned', 2);

  const response = await publishVersion(CI, 'branch:abandoned', id);

  expect(response.status).toBe(NOT_FOUND);
});

it('deletes a live board with its files after 30 days with no publish and no visit', async () => {
  const id = await uploadVersion(ALICE, UNUSED_BOARD, { 'a.html': 'one' });

  await passDays(UNUSED_BOARD, LIFETIME_DAYS - 1);

  expect(await readStatus(UNUSED_BOARD, id, 'a.html')).toBe(OK);

  await passDays(UNUSED_BOARD, 2);

  const stored = await env.STORIES.list();

  expect(await readStatus(UNUSED_BOARD, id, 'a.html')).toBe(NOT_FOUND);
  expect(stored.objects.filter(({ key }) => key.includes(UNUSED_BOARD))).toStrictEqual([]);
});

it('keeps a live board that somebody visited within 30 days', async () => {
  const id = await uploadVersion(ALICE, ALICES_BOARD, { 'a.html': 'one' });

  await passDays(ALICES_BOARD, LIFETIME_DAYS - 1);
  await openBoard(BOB, ALICES_BOARD);
  await passDays(ALICES_BOARD, LIFETIME_DAYS - 1);

  expect(await readStatus(ALICES_BOARD, id, 'a.html')).toBe(OK);
});

it('counts the 30 days from the end of a visit', async () => {
  const id = await uploadVersion(ALICE, LONG_VISIT_BOARD, { 'a.html': 'one' });

  await openBoard(BOB, LONG_VISIT_BOARD);
  await passDays(LONG_VISIT_BOARD, LIFETIME_DAYS - 1);
  await passDays(LONG_VISIT_BOARD, LIFETIME_DAYS - 1);

  expect(await readStatus(LONG_VISIT_BOARD, id, 'a.html')).toBe(OK);
});

it('deletes the files of an old version later when R2 refuses a deletion at first', async () => {
  const name = 'branch:refused';

  await uploadVersion(CI, name, { 'a.html': 'one' });
  await uploadVersion(CI, name, { 'a.html': 'two' });

  // R2 refuses a key of this length, and with it each deletion of the clean-up.
  await runInDurableObject(env.BOARDS.getByName(name), (_board, { storage }) => {
    storage.sql.exec('INSERT INTO files (hash) VALUES (?)', 'a'.repeat(TOO_LONG_KEY));
  });

  // The runtime of the test does not try an alarm again, as Cloudflare after its last try.
  await expect(passDays(name, LIFETIME_DAYS + 1)).rejects.toThrow('not valid');

  // The failure ended the instance of the board, so this starts a new one.
  await runInDurableObject(env.BOARDS.getByName(name), (_board, { storage }) => {
    storage.sql.exec('DELETE FROM files WHERE length(hash) = ?', TOO_LONG_KEY);
  });

  await passDays(name, 1);

  const { objects } = await env.STORIES.list({ prefix: `files/${name}/` });

  expect(objects.map(({ key }) => key)).toStrictEqual([`files/${name}/${toHash('two')}`]);
});

it('deletes a board of the time before the last use was kept, 30 days after the next list', async () => {
  const board = env.BOARDS.getByName(FORMER_BOARD);
  const { id } = await board.createVersion({ files: {} });

  await board.publishVersion(id, { kind: 'ci' }, {});

  await runInDurableObject(board, async (_board, { storage }) => {
    storage.kv.delete('last-use');
    await storage.deleteAlarm();
  });

  await env.STORIES.put(`boards/${FORMER_BOARD}`, null);
  await send(ALICE, '/api/boards');

  await vi.waitFor(async () => {
    expect(
      await runInDurableObject(board, async (_board, { storage }) => storage.getAlarm()),
    ).toBeTruthy();
  });

  await passDays(FORMER_BOARD, LIFETIME_DAYS + 1);

  const list = await send(ALICE, '/api/boards');

  expect(await list.text()).not.toContain(`"${FORMER_BOARD}"`);
});
