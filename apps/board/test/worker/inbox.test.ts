import type { JWTPayload } from 'jose';

import { runDurableObjectAlarm } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';

import type { InboxItem } from '#server/inbox.ts';
import type { Mention } from '#server/mention.ts';
import type { Thread } from '#server/thread.ts';

import { INBOX } from '#server/inbox.ts';

import { ALICE, ALICES_BOARD, BOB, CI } from './access-token.ts';
import { openBoard } from './board-socket.ts';
import { addReply, DRAFT, openThread, readThread, sendFromBrowser } from './thread-request.ts';
import { uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const NO_CONTENT = 204;
const FORBIDDEN = 403;
const LONGEST_EXCERPT = 200;

const AT_ALICE = { id: ALICE.sub, kind: 'person' as const, name: 'Alice Adams', start: 0 };

interface CommentDraft {
  readonly mentions?: readonly Mention[];
  readonly text: string;
}

// The boards of all tests are on one server, so a test names the one that it reads.
async function readInbox(claims: JWTPayload, board: string): Promise<readonly InboxItem[]> {
  await runDurableObjectAlarm(env.BOARDS.getByName(board));

  const response = await send(claims, '/api/inbox');
  const { items } = INBOX.parse(await response.json());

  return items.filter((item) => item.board === board);
}

async function writeComment(
  claims: JWTPayload,
  board: string,
  body: CommentDraft,
): Promise<Thread> {
  const answer = await sendFromBrowser(claims, board, {
    body: { ...DRAFT, ...body },
    method: 'POST',
    path: '',
  });

  return readThread(answer);
}

async function setStatus(board: string, { id }: Thread, status: string): Promise<void> {
  const answer = await sendFromBrowser(BOB, board, {
    body: { status },
    method: 'PATCH',
    path: `/${String(id)}`,
  });

  expect(answer).toMatchObject({ ok: true });
}

describe('the Inbox of a person', () => {
  it('has a mention, with the start of the comment in one line', async () => {
    const board = 'branch:inbox-mention';

    await openThread(board);
    await openBoard(ALICE, board);

    const text = `@Alice Adams\nlook ${'x'.repeat(LONGEST_EXCERPT)}`;

    const thread = await vi.waitFor(async () =>
      writeComment(BOB, board, { mentions: [AT_ALICE], text }),
    );

    expect(await readInbox(ALICE, board)).toStrictEqual([
      {
        author: thread.comments[0]?.author,
        board,
        commentId: thread.comments[0]?.id,
        createdAt: thread.comments[0]?.createdAt,
        reason: 'mention',
        text: text.replaceAll('\n', ' ').slice(0, LONGEST_EXCERPT),
        threadId: thread.id,
      },
    ]);

    expect(await readInbox(BOB, board)).toStrictEqual([]);
  });

  it('has the newest answer in a thread where they wrote, until they look at it', async () => {
    const board = 'branch:inbox-reply';
    const thread = await openThread(board);

    await addReply(BOB, board, thread);

    const { comments } = await addReply(BOB, board, thread);

    expect(await readInbox(ALICE, board)).toMatchObject([
      { commentId: comments.at(-1)?.id, reason: 'reply', threadId: thread.id },
    ]);

    const read = await sendFromBrowser(ALICE, board, {
      method: 'POST',
      path: `/${String(thread.id)}/read`,
    });

    expect(read.status).toBe(NO_CONTENT);
    expect(await readInbox(ALICE, board)).toStrictEqual([]);
  });

  it('keeps an answer in a thread that somebody resolved', async () => {
    const board = 'branch:inbox-resolved';
    const thread = await openThread(board);

    await addReply(BOB, board, thread);
    await setStatus(board, thread, 'resolved');

    expect(await readInbox(ALICE, board)).toMatchObject([{ reason: 'reply' }]);
  });

  it('gets the comments of a board that counted them before there was an Inbox', async () => {
    const board = 'branch:inbox-former';
    const key = `unread-mentions/${ALICE.sub}/${board}`;

    await addReply(BOB, board, await openThread(board));
    await env.STORIES.put(key, null, { customMetadata: { count: '1' } });
    await send(ALICE, '/api/inbox');

    await vi.waitFor(async () => {
      const response = await send(ALICE, '/api/inbox');
      const { items } = INBOX.parse(await response.json());

      expect(items.filter((item) => item.board === board)).toHaveLength(1);
    });
  });

  it('is nothing for CI', async () => {
    const response = await send(CI, '/api/inbox');

    expect(response.status).toBe(FORBIDDEN);
  });
});

describe('a comment on the live board of a person', () => {
  it('is in the Inbox, until its thread is resolved', async () => {
    await uploadVersion(ALICE, ALICES_BOARD, { 'web/iframe.html': 'draft' });

    const first = await writeComment(BOB, ALICES_BOARD, { text: 'Too low.' });
    const second = await writeComment(BOB, ALICES_BOARD, { text: 'Too dark.' });

    await writeComment(ALICE, ALICES_BOARD, { text: 'A note for me.' });

    expect(await readInbox(ALICE, ALICES_BOARD)).toMatchObject([
      { reason: 'comment', text: 'Too dark.', threadId: second.id },
      { reason: 'comment', text: 'Too low.', threadId: first.id },
    ]);

    await setStatus(ALICES_BOARD, second, 'resolved');

    expect(await readInbox(ALICE, ALICES_BOARD)).toMatchObject([{ threadId: first.id }]);
  });

  it('stands behind an earlier mention in its thread', async () => {
    const board = `live:${ALICE.sub}:1111111111111111`;

    await uploadVersion(ALICE, board, { 'web/iframe.html': 'draft' });

    const thread = await writeComment(BOB, board, { mentions: [AT_ALICE], text: '@Alice Adams' });

    await addReply(BOB, board, thread);

    expect(await readInbox(ALICE, board)).toMatchObject([
      { commentId: thread.comments[0]?.id, reason: 'mention' },
    ]);
  });

  it('stays in the Inbox when an edit takes the mention out', async () => {
    const board = `live:${ALICE.sub}:2222222222222222`;

    await uploadVersion(ALICE, board, { 'web/iframe.html': 'draft' });

    const thread = await writeComment(BOB, board, { mentions: [AT_ALICE], text: '@Alice Adams' });

    const edit = await sendFromBrowser(BOB, board, {
      body: { mentions: [], text: 'Too low.' },
      method: 'PATCH',
      path: `/${String(thread.id)}/comments/${String(thread.comments[0]?.id)}`,
    });

    expect(edit).toMatchObject({ ok: true });
    expect(await readInbox(ALICE, board)).toMatchObject([{ reason: 'comment', text: 'Too low.' }]);
  });
});
