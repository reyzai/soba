import type { JWTPayload } from 'jose';

import { describe, expect, it } from 'vitest';

import { THREAD_PAGE } from '#server/thread.ts';

import { ALICE, ALICES_BOARD, BOB, CI } from './access-token.ts';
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
const FORBIDDEN = 403;

const REPLY = { body: { text: 'Moved it up.' }, method: 'POST' };

const RESOLVE = { body: { status: 'resolved' }, method: 'PATCH' };

const TOOLS: readonly (readonly [string, JWTPayload, object])[] = [
  ['the agent of a person', BOB, { id: BOB.sub, isAgent: true, kind: 'person', name: 'Bob Brown' }],
  ['CI', CI, { kind: 'ci' }],
];

describe.each(TOOLS)('%s', (_tool, claims, author) => {
  const board = `branch:tools-${JSON.stringify(author).length}`;

  it('reads the open threads, answers one and resolves it', async () => {
    const thread = await openThread(board);
    const done = await createThread(board, 'Done already');

    await sendFromBrowser(ALICE, board, { ...RESOLVE, path: `/${String(done.id)}` });

    const list = await sendFromTool(claims, board, { method: 'GET', path: '?status=open' });

    expect(THREAD_PAGE.parse(await list.json())).toStrictEqual({ next: null, threads: [thread] });

    const answer = await sendFromTool(claims, board, {
      ...REPLY,
      path: `/${String(thread.id)}/comments`,
    });

    expect(answer.status).toBe(CREATED);

    const { comments } = await readThread(answer);

    // The mark tells the page that a tool wrote the comment.
    expect(comments.at(-1)).toMatchObject({
      author,
      text: 'Moved it up.',
    });

    const resolved = await sendFromTool(claims, board, {
      ...RESOLVE,
      path: `/${String(thread.id)}`,
    });

    expect(await readThread(resolved)).toMatchObject({ status: 'resolved' });
  });

  it('opens no thread, opens none again, and changes no comment', async () => {
    const thread = await openThread(board);
    const threadPath = `/${String(thread.id)}`;
    const commentPath = `${threadPath}/comments/${String(thread.comments[0]?.id)}`;

    const responses = await Promise.all([
      sendFromTool(claims, board, { body: DRAFT, method: 'POST', path: '' }),
      sendFromTool(claims, board, {
        body: { status: 'open' },
        method: 'PATCH',
        path: threadPath,
      }),
      sendFromTool(claims, board, { body: { text: 'New' }, method: 'PATCH', path: commentPath }),
      sendFromTool(claims, board, { method: 'DELETE', path: commentPath }),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([
      FORBIDDEN,
      FORBIDDEN,
      FORBIDDEN,
      FORBIDDEN,
    ]);
  });
});

it('gives CI no access to the threads of a live board', async () => {
  await uploadVersion(ALICE, ALICES_BOARD, { 'web/iframe.html': 'live' });

  const { id } = await createThread(ALICES_BOARD);

  const responses = await Promise.all([
    sendFromTool(CI, ALICES_BOARD, { method: 'GET', path: '' }),
    sendFromTool(CI, ALICES_BOARD, { ...REPLY, path: `/${String(id)}/comments` }),
    sendFromTool(CI, ALICES_BOARD, { ...RESOLVE, path: `/${String(id)}` }),
  ]);

  expect(responses.map(({ status }) => status)).toStrictEqual([FORBIDDEN, FORBIDDEN, FORBIDDEN]);
});

it('gives a long list in parts', async () => {
  const board = 'branch:tool-pages';
  const first = await openThread(board);
  const second = await createThread(board);

  const list = await sendFromTool(BOB, board, {
    method: 'GET',
    path: `?after=${String(first.id)}`,
  });

  expect(THREAD_PAGE.parse(await list.json())).toStrictEqual({ next: null, threads: [second] });
});

it('refuses a list by a status that no thread has', async () => {
  const response = await sendFromTool(BOB, 'branch:bad-status', {
    method: 'GET',
    path: '?status=done',
  });

  expect(response.status).toBe(BAD_REQUEST);
});
