import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Thread } from '#server/thread.ts';

import type { Visit } from './board-socket.ts';

import { ALICE, BOB, CI } from './access-token.ts';
import { openBoard } from './board-socket.ts';
import {
  addReply,
  createThread,
  DRAFT,
  openThread,
  readThread,
  sendFromBrowser,
} from './thread-request.ts';
import { toBoardPath, uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const CREATED = 201;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const CONTENT_TOO_LARGE = 413;

const MAX_TEXT_LENGTH = 4000;
const MAX_ANCHOR_LENGTH = 1024;
const MAX_COMMENTS = 100;
const MAX_THREADS = 1000;
const MAX_BODY_BYTES = 65_536;

// More than one message of threads holds.
const LONG_THREAD_COUNT = 80;

const TIME = '2026-05-04T09:30:00.000Z';
const LATER = '2026-05-04T09:45:00.000Z';

const THIRTY_ONE_DAYS_MS = 2_678_400_000;

const ALICE_AS_AUTHOR = {
  id: ALICE.sub,
  isAgent: false,
  kind: 'person',
  name: ALICE.custom.name,
  photo: ALICE.custom.picture,
};

afterEach(() => {
  vi.useRealTimers();
});

function setTime(now: string): void {
  vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] });
}

function toCommentPath(thread: Thread, index: number): string {
  return `/${String(thread.id)}/comments/${String(thread.comments[index]?.id)}`;
}

// Writes the rows itself, to save a request for each thread.
async function addThreads(board: string, count: number): Promise<void> {
  await runInDurableObject(env.BOARDS.getByName(board), (_board, { storage }) => {
    storage.sql.exec(
      'INSERT INTO threads (place, x, y) SELECT ?, 0, 0 FROM json_each(?)',
      DRAFT.place,
      JSON.stringify(Array.from({ length: count }, () => null)),
    );
  });
}

// Reads every thread as a page does: over its socket, one message after another.
async function loadThreads(
  { socket }: Pick<Visit, 'socket'>,
  after: number | null = null,
): Promise<Thread[][]> {
  socket.send({ after, type: 'read-threads' });

  const message = await socket.read();

  if (message instanceof ArrayBuffer || message === 'pong' || message.type !== 'threads') {
    throw new Error('The answer holds no threads.');
  }

  const { next, threads } = message;

  return next === null ? [threads] : [threads, ...(await loadThreads({ socket }, next))];
}

// A comment of an earlier time holds the address in its row.
it('gives the email address of a person to nobody, also not the one of an old comment', async () => {
  const board = 'branch:email';
  const thread = await openThread(board);

  await runInDurableObject(env.BOARDS.getByName(board), (_board, { storage }) => {
    storage.sql.exec(
      'UPDATE comments SET author = ?',
      JSON.stringify({ ...ALICE_AS_AUTHOR, email: ALICE.email }),
    );
  });

  const answers = await Promise.all([
    sendFromBrowser(BOB, board, { method: 'GET', path: '' }),
    sendFromBrowser(BOB, board, {
      body: { text: 'Yes.' },
      method: 'POST',
      path: `/${String(thread.id)}/comments`,
    }),
  ]);

  const texts = await Promise.all(answers.map(async (answer) => answer.text()));

  expect(texts.join('\n')).toContain(ALICE_AS_AUTHOR.name);
  expect(texts.join('\n')).not.toContain('@example.com');
});

describe('a person', () => {
  it('opens a thread on a point of a screen, and the server names the author and the time', async () => {
    const board = 'branch:create-thread';

    await uploadVersion(CI, board, { 'web/iframe.html': board });
    setTime(TIME);

    const response = await sendFromBrowser(ALICE, board, {
      body: { ...DRAFT, author: { name: 'Bob Brown' }, createdAt: LATER },
      method: 'POST',
      path: '',
    });

    const thread = await readThread(response);

    expect(response.status).toBe(CREATED);

    expect(thread).toStrictEqual({
      anchor: DRAFT.anchor,
      comments: [
        {
          author: ALICE_AS_AUTHOR,
          createdAt: TIME,
          editedAt: null,
          id: thread.comments[0]?.id,
          text: DRAFT.text,
        },
      ],
      id: thread.id,
      place: DRAFT.place,
      point: DRAFT.point,
      status: 'open',
    });
  });

  it('opens a thread without an anchor', async () => {
    const board = 'branch:no-anchor';

    await uploadVersion(CI, board, { 'web/iframe.html': board });

    const { anchor: _anchor, ...draft } = DRAFT;
    const response = await sendFromBrowser(ALICE, board, { body: draft, method: 'POST', path: '' });

    expect(await readThread(response)).toMatchObject({ anchor: null });
  });

  it('replies to a thread of someone else', async () => {
    const board = 'branch:reply';
    const thread = await addReply(BOB, board, await openThread(board));

    expect(thread.comments).toMatchObject([
      { author: { name: 'Alice Adams' }, text: DRAFT.text },
      { author: { isAgent: false, name: 'Bob Brown' }, text: 'It is.' },
    ]);
  });

  it('resolves a thread of someone else, and opens it again', async () => {
    const board = 'branch:resolve';
    const { id } = await openThread(board);
    const path = `/${String(id)}`;

    const resolved = await sendFromBrowser(BOB, board, {
      body: { status: 'resolved' },
      method: 'PATCH',
      path,
    });

    expect(await readThread(resolved)).toMatchObject({ id, status: 'resolved' });

    const reopened = await sendFromBrowser(BOB, board, {
      body: { status: 'open' },
      method: 'PATCH',
      path,
    });

    expect(await readThread(reopened)).toMatchObject({ id, status: 'open' });
  });
});

describe('an author', () => {
  it('edits their own comment, and the thread shows when', async () => {
    const board = 'branch:edit';

    setTime(TIME);

    const thread = await openThread(board);

    setTime(LATER);

    const response = await sendFromBrowser(ALICE, board, {
      body: { text: '<b>Lower</b> & bolder' },
      method: 'PATCH',
      path: toCommentPath(thread, 0),
    });

    const { comments } = await readThread(response);

    expect(comments).toMatchObject([
      { createdAt: TIME, editedAt: LATER, text: '<b>Lower</b> & bolder' },
    ]);
  });

  it('deletes their own reply', async () => {
    const board = 'branch:delete-reply';
    const thread = await addReply(BOB, board, await openThread(board));

    const response = await sendFromBrowser(BOB, board, {
      method: 'DELETE',
      path: toCommentPath(thread, 1),
    });

    expect(response.status).toBe(NO_CONTENT);

    expect(await loadThreads(await openBoard(ALICE, board))).toStrictEqual([
      [{ ...thread, comments: thread.comments.slice(0, 1) }],
    ]);
  });

  it('deletes the whole thread with its first comment', async () => {
    const board = 'branch:delete-first-comment';
    const thread = await addReply(BOB, board, await openThread(board));

    const response = await sendFromBrowser(ALICE, board, {
      method: 'DELETE',
      path: toCommentPath(thread, 0),
    });

    expect(response.status).toBe(NO_CONTENT);
    expect(await loadThreads(await openBoard(ALICE, board))).toStrictEqual([[]]);
  });

  it.each([
    ['edits', { body: { text: 'Mine now' }, method: 'PATCH' }],
    ['deletes', { method: 'DELETE' }],
  ])('is the only one who %s a comment', async (_title, request) => {
    const board = `branch:foreign-comment-${request.method}`;
    const thread = await openThread(board);

    const response = await sendFromBrowser(BOB, board, {
      ...request,
      path: toCommentPath(thread, 0),
    });

    expect(response.status).toBe(FORBIDDEN);
    expect(await loadThreads(await openBoard(ALICE, board))).toStrictEqual([[thread]]);
  });
});

describe('an open page', () => {
  it('gets the threads that wait there, open and resolved', async () => {
    const board = 'branch:load';
    const first = await openThread(board);
    const second = await createThread(board, 'And the title?');

    const response = await sendFromBrowser(ALICE, board, {
      body: { status: 'resolved' },
      method: 'PATCH',
      path: `/${String(first.id)}`,
    });

    const alice = await openBoard(ALICE, board);

    expect(await loadThreads(alice)).toStrictEqual([[await readThread(response), second]]);
  });

  it('gets many long threads in more than one message, each thread once', async () => {
    const board = 'branch:load-in-parts';
    const first = await openThread(board);

    const others = await Promise.all(
      Array.from({ length: LONG_THREAD_COUNT }, async () =>
        createThread(board, 'x'.repeat(MAX_TEXT_LENGTH)),
      ),
    );

    const parts = await loadThreads(await openBoard(ALICE, board));

    expect(parts.length).toBeGreaterThan(1);

    expect(parts.flat().map(({ id }) => id)).toStrictEqual(
      [first, ...others].map(({ id }) => id).toSorted((one, other) => one - other),
    );
  });

  it('gets each change live, its own changes too', async () => {
    const board = 'branch:live-comments';
    const first = await openThread(board);
    const { socket } = await openBoard(ALICE, board);

    const created = await createThread(board, 'And the title?');

    expect(await socket.read()).toStrictEqual({ thread: created, type: 'thread' });

    const replied = await addReply(BOB, board, first);

    expect(await socket.read()).toStrictEqual({ isUnread: true, thread: replied, type: 'thread' });

    await sendFromBrowser(BOB, board, { method: 'DELETE', path: toCommentPath(replied, 1) });

    expect(await socket.read()).toStrictEqual({ thread: first, type: 'thread' });

    await sendFromBrowser(ALICE, board, { method: 'DELETE', path: toCommentPath(first, 0) });

    expect(await socket.read()).toStrictEqual({ id: first.id, type: 'thread-deleted' });
  });
});

describe('the threads of a board', () => {
  it('stay when the version under them expires', async () => {
    const board = 'branch:outlive-version';
    const thread = await openThread(board);

    await uploadVersion(CI, board, { 'web/iframe.html': 'next' });
    vi.useFakeTimers({ now: Date.now() + THIRTY_ONE_DAYS_MS, toFake: ['Date'] });
    await runDurableObjectAlarm(env.BOARDS.getByName(board));
    vi.useRealTimers();

    expect(await loadThreads(await openBoard(ALICE, board))).toStrictEqual([[thread]]);
  });

  it('go with the board, and a page left open can add none', async () => {
    const board = 'branch:deleted-with-threads';

    await openThread(board);
    await send(CI, toBoardPath(board), { method: 'DELETE' });

    const late = await sendFromBrowser(ALICE, board, { body: DRAFT, method: 'POST', path: '' });

    expect(late.status).toBe(NOT_FOUND);
    expect(await late.json()).toStrictEqual({ error: 'UNKNOWN_BOARD' });
    expect(await loadThreads(await openBoard(ALICE, board))).toStrictEqual([[]]);
  });
});

describe('refuses', () => {
  it.each([
    ['an empty text', { ...DRAFT, text: ' \n ' }],
    ['a text over 4,000 characters', { ...DRAFT, text: 'x'.repeat(MAX_TEXT_LENGTH + 1) }],
    ['an anchor over 1,024 characters', { ...DRAFT, anchor: 'x'.repeat(MAX_ANCHOR_LENGTH + 1) }],
    ['a thread without a point', { ...DRAFT, point: undefined }],
  ])('%s', async (_title, body) => {
    const response = await sendFromBrowser(ALICE, 'branch:bad-thread', {
      body,
      method: 'POST',
      path: '',
    });

    expect(response.status).toBe(BAD_REQUEST);
    expect(await response.json()).toStrictEqual({ error: 'INVALID_INPUT' });
  });

  it('a body over 64 KiB', async () => {
    const response = await sendFromBrowser(ALICE, 'branch:bad-thread', {
      body: { text: 'x'.repeat(MAX_BODY_BYTES) },
      method: 'POST',
      path: '',
    });

    expect(response.status).toBe(CONTENT_TOO_LARGE);
  });

  it.each([
    ['a reply to', { body: { text: 'Hello' }, method: 'POST', path: '/404/comments' }],
    ['a change of', { body: { status: 'resolved' }, method: 'PATCH', path: '/404' }],
    ['a reply to', { body: { text: 'Hello' }, method: 'POST', path: '/none/comments' }],
  ])('%s a thread that does not exist', async (_title, request) => {
    const response = await sendFromBrowser(ALICE, 'branch:no-thread', request);

    expect(response.status).toBe(NOT_FOUND);
    expect(await response.json()).toStrictEqual({ error: 'UNKNOWN_THREAD' });
  });

  it('a comment that another thread holds', async () => {
    const board = 'branch:wrong-thread';
    const first = await openThread(board);
    const second = await createThread(board);

    const response = await sendFromBrowser(ALICE, board, {
      method: 'DELETE',
      path: `/${String(second.id)}/comments/${String(first.comments[0]?.id)}`,
    });

    expect(response.status).toBe(NOT_FOUND);
    expect(await response.json()).toStrictEqual({ error: 'UNKNOWN_COMMENT' });
  });

  it('a comment beyond 100 in one thread', async () => {
    const board = 'branch:full-thread';
    const thread = await openThread(board);

    await Promise.all(
      Array.from({ length: MAX_COMMENTS - 1 }, async () => addReply(BOB, board, thread)),
    );

    const response = await sendFromBrowser(BOB, board, {
      body: { text: 'One more' },
      method: 'POST',
      path: `/${String(thread.id)}/comments`,
    });

    expect(response.status).toBe(CONFLICT);
    expect(await response.json()).toStrictEqual({ error: 'THREAD_FULL' });
  });

  it('a thread beyond 1,000 on one board', async () => {
    const board = 'branch:full-board';

    await openThread(board);
    await addThreads(board, MAX_THREADS - 2);

    // The last one that the board takes.
    await createThread(board);

    const response = await sendFromBrowser(ALICE, board, { body: DRAFT, method: 'POST', path: '' });

    expect(response.status).toBe(CONFLICT);
    expect(await response.json()).toStrictEqual({ error: 'BOARD_FULL' });
  });
});
