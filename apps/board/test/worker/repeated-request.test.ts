import type { JWTPayload } from 'jose';

import { runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';

import type { Thread } from '#server/thread.ts';

import { THREAD_PAGE } from '#server/thread.ts';

import { ALICE, BOB, CI } from './access-token.ts';
import {
  createThread,
  DRAFT,
  openThread,
  readThread,
  sendFromBrowser,
  sendFromTool,
} from './thread-request.ts';
import { uploadVersion } from './upload.ts';

const CREATED = 201;
const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const UNPROCESSABLE_CONTENT = 422;

const REQUEST_ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

const LIFETIME_MS = 86_400_000;
const MINUTE_MS = 60_000;

const MAX_REQUESTS = 1000;

const NEW_THREAD = { body: { ...DRAFT, requestId: REQUEST_ID }, method: 'POST', path: '' };

afterEach(() => {
  vi.useRealTimers();
});

async function openBoardWithVersion(board: string): Promise<void> {
  await uploadVersion(CI, board, { 'web/iframe.html': board });
}

interface Reply {
  readonly id: number;
  readonly requestId?: string;
  readonly text?: string;
}

async function sendReply(
  claims: JWTPayload,
  board: string,
  { id, requestId = REQUEST_ID, text = 'It is.' }: Reply,
): Promise<Response> {
  return sendFromBrowser(claims, board, {
    body: { requestId, text },
    method: 'POST',
    path: `/${String(id)}/comments`,
  });
}

// Writes the rows itself, to save a request for each ID.
async function addRequestIds(board: string, count: number): Promise<void> {
  const ids = Array.from({ length: count }, () => crypto.randomUUID());

  await runInDurableObject(env.BOARDS.getByName(board), (_board, { storage }) => {
    storage.sql.exec(
      `INSERT INTO requests (author_id, id, body_hash, thread_id, created_at)
       SELECT ?, value, '', 1, ? FROM json_each(?)`,
      BOB.sub,
      Date.now(),
      JSON.stringify(ids),
    );
  });
}

async function listThreads(board: string): Promise<Thread[]> {
  const response = await sendFromTool(ALICE, board, { method: 'GET', path: '' });

  return THREAD_PAGE.parse(await response.json()).threads;
}

it('opens one thread for a request that comes twice, also at the same time', async () => {
  const board = 'branch:thread-twice';

  await openBoardWithVersion(board);

  const answers = await Promise.all([
    sendFromBrowser(ALICE, board, NEW_THREAD),
    sendFromBrowser(ALICE, board, NEW_THREAD),
  ]);

  const [first, second] = await Promise.all(answers.map(async (answer) => readThread(answer)));

  expect(answers.map(({ status }) => status)).toStrictEqual([CREATED, CREATED]);
  expect(second).toStrictEqual(first);
  expect(await listThreads(board)).toStrictEqual([first]);
});

it('adds one reply for a request that comes twice', async () => {
  const board = 'branch:reply-twice';
  const thread = await openThread(board);
  const first = await readThread(await sendReply(BOB, board, thread));
  const second = await sendReply(BOB, board, thread);

  expect(second.status).toBe(CREATED);
  expect(await readThread(second)).toStrictEqual(first);
  expect(await listThreads(board)).toStrictEqual([first]);
});

it('gives each person request IDs of their own', async () => {
  const board = 'branch:same-id-of-two-people';

  await openBoardWithVersion(board);
  await sendFromBrowser(ALICE, board, NEW_THREAD);
  await sendFromBrowser(BOB, board, NEW_THREAD);

  const threads = await listThreads(board);

  expect(threads.map(({ comments }) => comments[0]?.author)).toMatchObject([
    { id: ALICE.sub },
    { id: BOB.sub },
  ]);
});

it('refuses a request ID with another text, or for another thread', async () => {
  const board = 'branch:request-id-reused';
  const thread = await openThread(board);
  const other = await createThread(board);
  const { comments } = await readThread(await sendReply(BOB, board, thread));

  const answers = [
    await sendReply(BOB, board, { id: thread.id, text: 'It is not.' }),
    await sendReply(BOB, board, other),
    await sendFromBrowser(BOB, board, NEW_THREAD),
  ];

  const bodies = await Promise.all(answers.map(async (answer) => answer.json()));

  expect(answers.map(({ status }) => status)).toStrictEqual(
    answers.map(() => UNPROCESSABLE_CONTENT),
  );

  expect(bodies).toStrictEqual(answers.map(() => ({ error: 'REQUEST_ID_REUSED' })));
  expect(await listThreads(board)).toStrictEqual([{ ...thread, comments }, other]);
});

it('refuses a request ID that is no UUID', async () => {
  const body = { ...DRAFT, requestId: 'one' };
  const request = { body, method: 'POST', path: '' };
  const response = await sendFromBrowser(ALICE, 'branch:bad-request-id', request);

  expect(response.status).toBe(BAD_REQUEST);
  expect(await response.json()).toStrictEqual({ error: 'INVALID_INPUT' });
});

it('opens no second thread when the first one is deleted', async () => {
  const board = 'branch:deleted-before-retry';

  await openBoardWithVersion(board);

  const thread = await readThread(await sendFromBrowser(ALICE, board, NEW_THREAD));

  await sendFromBrowser(ALICE, board, {
    method: 'DELETE',
    path: `/${String(thread.id)}/comments/${String(thread.comments[0]?.id)}`,
  });

  const late = await sendFromBrowser(ALICE, board, NEW_THREAD);

  expect(late.status).toBe(NOT_FOUND);
  expect(await late.json()).toStrictEqual({ error: 'UNKNOWN_THREAD' });
  expect(await listThreads(board)).toStrictEqual([]);
});

it('keeps a request ID for 24 hours', async () => {
  const board = 'branch:old-request-id';

  await openBoardWithVersion(board);
  vi.useFakeTimers({ toFake: ['Date'] });

  const first = await readThread(await sendFromBrowser(ALICE, board, NEW_THREAD));

  vi.setSystemTime(Date.now() + LIFETIME_MS - MINUTE_MS);
  await sendFromBrowser(ALICE, board, NEW_THREAD);

  expect(await listThreads(board)).toStrictEqual([first]);

  vi.setSystemTime(Date.now() + MINUTE_MS);
  await sendFromBrowser(ALICE, board, NEW_THREAD);

  expect(await listThreads(board)).toHaveLength(2);
});

it('keeps the 1,000 newest request IDs', async () => {
  const board = 'branch:many-requests';

  await openBoardWithVersion(board);
  vi.useFakeTimers({ toFake: ['Date'] });

  const first = await readThread(await sendFromBrowser(ALICE, board, NEW_THREAD));

  vi.setSystemTime(Date.now() + MINUTE_MS);
  await addRequestIds(board, MAX_REQUESTS - 2);

  // The server drops an old ID only when it keeps a new one.
  await sendReply(BOB, board, { id: first.id });
  await sendFromBrowser(ALICE, board, NEW_THREAD);

  expect(await listThreads(board)).toMatchObject([{ id: first.id }]);

  await sendReply(BOB, board, { id: first.id, requestId: crypto.randomUUID() });
  await sendFromBrowser(ALICE, board, NEW_THREAD);

  expect(await listThreads(board)).toMatchObject([{ id: first.id }, { id: first.id + 1 }]);
});
