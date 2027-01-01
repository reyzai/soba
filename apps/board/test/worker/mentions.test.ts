import type { JWTPayload } from 'jose';

import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ServerMessage } from '#server/board-messages.ts';
import type { Mention } from '#server/mention.ts';
import type { ProjectPerson } from '#server/people-list.ts';
import type { CommentDraft, Thread } from '#server/thread.ts';

import { PEOPLE_LIST } from '#server/people-list.ts';
import { findProjectId } from '#server/project-board.ts';
import { PROJECT_LIST } from '#server/project.ts';

import type { Visit } from './board-socket.ts';

import { ALICE, BOB, CI } from './access-token.ts';
import { openBoard } from './board-socket.ts';
import { publishPage } from './project-request.ts';
import { DRAFT, openThread, readThread, sendFromBrowser, sendFromTool } from './thread-request.ts';
import { toBoardPath, uploadVersion } from './upload.ts';
import { BOARD_ORIGIN, send } from './worker-request.ts';

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const UNPROCESSABLE_CONTENT = 422;

const MAX_MENTIONS = 20;
const MAX_PLACE_LENGTH = 1024;
const MAX_RUNS = 8;
const NINETY_ONE_DAYS_MS = 7_862_400_000;

const OTHER_BOB = {
  custom: { name: 'bob brown' },
  email: 'other-bob@example.com',
  sub: 'c4d1f0de-0000-4000-8000-000000000003',
};

const LONG_ID = 1100;

// R2 takes no key as long as this ID.
const DORA = {
  custom: { name: 'Dora Dunn' },
  email: 'dora@example.com',
  sub: 'd'.repeat(LONG_ID),
};

const PAGE_HEADERS = { origin: BOARD_ORIGIN, 'sec-fetch-site': 'same-origin' };

const AT_BOB: Mention = { id: BOB.sub, kind: 'person', name: 'Bob Brown', start: 0 };
const AT_ALICE: Mention = { id: ALICE.sub, kind: 'person', name: 'Alice Adams', start: 0 };
const AT_NOBODY = { mentions: [] };
const AT_CLAUDE: Mention = { kind: 'agent', name: 'Claude Code', start: 0 };

interface CommentBody extends CommentDraft {
  readonly agentName?: string;
}

interface Conversation {
  readonly board: string;
  readonly claims?: JWTPayload;
  readonly thread: Thread;
}

afterEach(() => {
  vi.useRealTimers();
});

async function requestPeople(claims: JWTPayload, board: string): Promise<Response> {
  return send(claims, `${toBoardPath(board)}/people`, { headers: PAGE_HEADERS });
}

async function listPeople(board: string): Promise<readonly ProjectPerson[]> {
  const response = await requestPeople(ALICE, board);
  const { people } = PEOPLE_LIST.parse(await response.json());

  return people;
}

async function listKeys(prefix: string): Promise<readonly string[]> {
  const { objects } = await env.STORIES.list({ prefix });

  return objects.map(({ key }) => key);
}

async function countMentions(claims: JWTPayload, board: string): Promise<number | undefined> {
  await runDurableObjectAlarm(env.BOARDS.getByName(board));

  const response = await send(claims, '/api/projects');
  const { projects } = PROJECT_LIST.parse(await response.json());

  return projects.find(({ id }) => id === findProjectId(board))?.unreadCount;
}

// The server saves a visit after it opened the socket.
async function visitBoard(claims: JWTPayload, board: string): Promise<Visit> {
  const visit = await openBoard(claims, board);

  await vi.waitFor(async () => {
    const people = await listPeople(board);

    expect(people.map(({ id }) => id)).toContain(claims.sub);
  });

  return visit;
}

async function openForBoth(board: string): Promise<{ alice: Visit; bob: Visit }> {
  const bob = await openBoard(BOB, board);
  const alice = await openBoard(ALICE, board);

  // The room tells Bob that Alice is there.
  await bob.socket.read();

  return { alice, bob };
}

async function readChange({
  socket,
}: Pick<Visit, 'socket'>): Promise<Extract<ServerMessage, { type: 'thread' }>> {
  const message = await socket.read();

  if (message instanceof ArrayBuffer || message === 'pong') {
    throw new Error('The frame holds no message.');
  }

  return message.type === 'thread' ? message : readChange({ socket });
}

// An answer in the thread, from a page or from a tool.
async function addComment(
  sendRequest: typeof sendFromBrowser,
  { board, claims = ALICE, thread }: Conversation,
  body: CommentBody,
): Promise<Response> {
  return sendRequest(claims, board, {
    body,
    method: 'POST',
    path: `/${String(thread.id)}/comments`,
  });
}

async function markRead(board: string, { id }: Thread): Promise<void> {
  const response = await sendFromBrowser(BOB, board, {
    method: 'POST',
    path: `/${String(id)}/read`,
  });

  expect(response.status).toBe(NO_CONTENT);
}

async function editLast(
  board: string,
  { comments, id }: Thread,
  body: CommentBody,
): Promise<Response> {
  return sendFromBrowser(ALICE, board, {
    body,
    method: 'PATCH',
    path: `/${String(id)}/comments/${String(comments.at(-1)?.id)}`,
  });
}

describe('the people of a project', () => {
  it('are the ones who opened a board of it, with the last one first', async () => {
    const board = 'people:branch:main';

    await publishPage(board, 'one');
    await visitBoard(ALICE, board);

    // R2 keeps the time in whole milliseconds.
    await vi.waitFor(async () => {
      await visitBoard(BOB, 'people:branch:main');
    });

    expect(await listPeople('people:branch:feat/other')).toStrictEqual([
      { id: BOB.sub, name: 'Bob Brown' },
      { id: ALICE.sub, name: 'Alice Adams', photo: ALICE.custom.picture },
    ]);

    expect(await listPeople('elsewhere:branch:main')).toStrictEqual([]);
  });

  it('have an email address in the list only when two of them have one name', async () => {
    const board = 'namesakes:branch:main';

    await publishPage(board, 'one');
    await visitBoard(ALICE, board);
    await visitBoard(BOB, board);
    await visitBoard(OTHER_BOB, board);

    const people = await listPeople(board);
    const emails = Object.fromEntries(people.map(({ email, id }) => [id, email]));

    expect(emails).toStrictEqual({
      [ALICE.sub]: undefined,
      [BOB.sub]: BOB.email,
      [OTHER_BOB.sub]: OTHER_BOB.email,
    });
  });

  it('leave 90 days after their last visit, and come back with the next one', async () => {
    const board = 'left:branch:main';

    await publishPage(board, 'one');
    await visitBoard(BOB, board);
    vi.useFakeTimers({ now: Date.now() + NINETY_ONE_DAYS_MS, toFake: ['Date'] });

    expect(await listPeople(board)).toStrictEqual([]);

    vi.useRealTimers();

    await vi.waitFor(async () => {
      expect(await listKeys('people/left/')).toStrictEqual([]);
    });

    await visitBoard(BOB, board);

    expect(await listPeople(board)).toMatchObject([{ id: BOB.sub }]);
  });

  it.each([
    ['without the space around it', ' Carol Clark ', 'Carol Clark'],
    ['from the email address when it is only space', ' ', 'carol'],
  ])('have a name %s, so a comment can end with it', async (_title, name, shown) => {
    const board = `spaced-${shown.length}:branch:main`;
    const claims = { ...OTHER_BOB, custom: { name }, email: 'carol@example.com' };
    const mentions = [{ id: claims.sub, kind: 'person' as const, name: shown, start: 6 }];

    await publishPage(board, 'one');
    await visitBoard(claims, board);

    const body = { ...DRAFT, mentions, text: `Hello @${shown}` };

    expect(await listPeople(board)).toStrictEqual([{ id: claims.sub, name: shown }]);

    const response = await sendFromBrowser(ALICE, board, { body, method: 'POST', path: '' });
    const { comments } = await readThread(response);

    expect(comments[0]).toMatchObject({ mentions });
  });

  it('are no list for a tool, and none for CI', async () => {
    const path = `${toBoardPath('branch:people-tool')}/people`;
    const answers = await Promise.all([send(BOB, path), requestPeople(CI, 'branch:people-tool')]);

    expect(answers.map(({ status }) => status)).toStrictEqual([FORBIDDEN, FORBIDDEN]);
  });
});

describe('a mention', () => {
  it('stays with its comment, at its place in the text', async () => {
    const board = 'branch:mention';
    const thread = await openThread(board);

    await visitBoard(BOB, board);

    const mentions = [AT_BOB, { ...AT_CLAUDE, start: 15 }];
    const text = '@Bob Brown and @Claude Code look.';

    const { comments } = await readThread(
      await addComment(sendFromBrowser, { board, thread }, { mentions, text }),
    );

    expect(comments.at(-1)).toMatchObject({ mentions, text });
    expect(comments[0]).not.toHaveProperty('mentions');
  });

  it.each([
    ['whose name is not at its place', { mentions: [AT_CLAUDE], text: 'Hi @Claude Code' }],
    ['at the place of another one', { mentions: [AT_CLAUDE, AT_CLAUDE], text: '@Claude Code' }],
    [
      'beyond 20 in one comment',
      {
        mentions: Array.from({ length: MAX_MENTIONS + 1 }, (_mention, index): Mention => ({
          kind: 'agent',
          name: 'Udon',
          start: index * '@Udon '.length,
        })),
        text: '@Udon '.repeat(MAX_MENTIONS + 1),
      },
    ],
  ])('is refused %s', async (_title, body) => {
    const board = 'branch:bad-mention';
    const thread = await openThread(board);

    const answers = await Promise.all([
      sendFromBrowser(ALICE, board, { body: { ...DRAFT, ...body }, method: 'POST', path: '' }),
      addComment(sendFromBrowser, { board, thread }, body),
      editLast(board, thread, body),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual(answers.map(() => BAD_REQUEST));
  });

  it.each([
    ['who never opened the project', { ...AT_BOB, id: OTHER_BOB.sub }],
    ['under the name of another one', { ...AT_BOB, name: 'Alice Adams' }],
  ])('is refused of a person %s', async (_title, mention) => {
    const board = 'stranger:branch:main';

    await publishPage(board, 'one');
    await visitBoard(BOB, board);

    const body = { mentions: [mention], text: `@${mention.name}` };

    const response = await sendFromBrowser(ALICE, board, {
      body: { ...DRAFT, ...body },
      method: 'POST',
      path: '',
    });

    expect(response.status).toBe(UNPROCESSABLE_CONTENT);
    expect(await response.json()).toStrictEqual({ error: 'UNKNOWN_PERSON' });
  });

  it('is refused in a comment that a tool wrote', async () => {
    const board = 'branch:agent-mentions-agent';
    const thread = await openThread(board);
    const body = { mentions: [AT_CLAUDE], text: '@Claude Code go on' };

    const answers = await Promise.all([
      addComment(sendFromTool, { board, thread }, body),
      addComment(sendFromTool, { board, claims: CI, thread }, body),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual([FORBIDDEN, FORBIDDEN]);
  });

  it('of a person who left stays when its author changes the comment', async () => {
    const board = 'branch:mention-of-the-past';
    const thread = await openThread(board);

    await visitBoard(BOB, board);

    const body = { mentions: [AT_BOB], text: '@Bob Brown look' };
    const changed = await readThread(await addComment(sendFromBrowser, { board, thread }, body));

    await env.STORIES.delete(`people//${BOB.sub}`);

    const edit = { ...body, text: '@Bob Brown look here' };
    const { comments } = await readThread(await editLast(board, changed, edit));

    expect(comments.at(-1)).toMatchObject({ mentions: [AT_BOB] });
    expect(await addComment(sendFromBrowser, { board, thread }, body)).toMatchObject({ ok: false });
  });
});

describe('a comment with a mention', () => {
  it('that comes a second time answers as the first time, also after its person left', async () => {
    const board = 'branch:mention-again';
    const thread = await openThread(board);

    await visitBoard(BOB, board);

    const reply = { mentions: [AT_BOB], requestId: crypto.randomUUID(), text: '@Bob Brown look' };
    const draft = { ...DRAFT, ...reply, requestId: crypto.randomUUID() };

    async function sendBoth(): Promise<readonly Response[]> {
      return Promise.all([
        addComment(sendFromBrowser, { board, thread }, reply),
        sendFromBrowser(ALICE, board, { body: draft, method: 'POST', path: '' }),
      ]);
    }

    await sendBoth();
    await env.STORIES.delete(`people//${BOB.sub}`);

    const answers = await sendBoth();
    const [replied, opened] = await Promise.all(answers.map(async (answer) => readThread(answer)));

    expect(replied).toMatchObject({ comments: [{}, { mentions: [AT_BOB] }], id: thread.id });
    expect(opened).toMatchObject({ comments: [{ mentions: [AT_BOB] }] });
  });

  it('keeps the ones at their place after an edit of a page from before the mentions', async () => {
    const board = 'branch:old-page';
    const thread = await openThread(board);

    await visitBoard(BOB, board);

    const text = '@Bob Brown and @Claude Code look';
    const mentions = [AT_BOB, { ...AT_CLAUDE, start: 15 }];
    const sent = await readThread(await editLast(board, thread, { mentions, text }));

    const edited = await readThread(
      await editLast(board, sent, { text: '@Bob Brown, and @Claude Code look' }),
    );

    expect(edited.comments[0]).toMatchObject({ mentions: [AT_BOB] });

    const emptied = await readThread(await editLast(board, edited, { ...AT_NOBODY, text }));

    expect(emptied.comments[0]).not.toHaveProperty('mentions');
  });
});

describe('a person whom a comment mentions', () => {
  it('has the thread as unread on each of their pages, until they looked at it', async () => {
    const board = 'branch:unread';
    const thread = await openThread(board);
    const first = await visitBoard(BOB, board);
    const second = await openBoard(BOB, board);
    const alice = await openBoard(ALICE, board);

    await addComment(
      sendFromBrowser,
      { board, thread },
      { mentions: [AT_BOB], text: '@Bob Brown look' },
    );

    expect(await readChange(first)).toMatchObject({ isUnread: true });
    expect(await readChange(second)).toMatchObject({ isUnread: true });
    expect(await readChange(alice)).not.toHaveProperty('isUnread');

    const later = await openBoard(BOB, board);

    later.socket.send({ after: null, type: 'read-threads' });

    expect(await later.socket.read()).toMatchObject({ unreadThreadIds: [thread.id] });

    await markRead(board, thread);

    expect(await readChange(first)).not.toHaveProperty('isUnread');
    expect(await readChange(second)).not.toHaveProperty('isUnread');

    later.socket.send({ after: null, type: 'read-threads' });

    expect(await readChange(later)).not.toHaveProperty('isUnread');
    expect(await later.socket.read()).not.toHaveProperty('unreadThreadIds');
  });

  it('gets a mention of an edit too, and loses one that goes', async () => {
    const board = 'branch:unread-edit';
    const thread = await openThread(board);
    const bob = await visitBoard(BOB, board);

    await editLast(board, thread, { mentions: [AT_BOB], text: '@Bob Brown' });

    expect(await readChange(bob)).toMatchObject({ isUnread: true });

    await editLast(board, thread, { text: 'Never mind' });

    expect(await readChange(bob)).not.toHaveProperty('isUnread');
  });

  it('does not get a mention again when somebody changes another part of the comment', async () => {
    const board = 'branch:read-edit';
    const thread = await openThread(board);
    const bob = await visitBoard(BOB, board);

    await editLast(board, thread, { mentions: [AT_BOB], text: '@Bob Brown' });
    await markRead(board, thread);
    await readChange(bob);
    await readChange(bob);
    await editLast(board, thread, { mentions: [AT_BOB], text: '@Bob Brown, please' });

    expect(await readChange(bob)).not.toHaveProperty('isUnread');
  });

  it('gets no mark for a mention of themselves', async () => {
    const board = 'branch:self-mention';
    const thread = await openThread(board);
    const alice = await visitBoard(ALICE, board);

    await addComment(
      sendFromBrowser,
      { board, thread },
      { mentions: [AT_ALICE], text: '@Alice Adams' },
    );

    expect(await readChange(alice)).not.toHaveProperty('isUnread');
  });
});

describe('the number of unread threads', () => {
  it('stands at each project, for the person alone', async () => {
    const board = 'counted:branch:main';

    await publishPage(board, 'one');

    const bob = await visitBoard(BOB, board);

    const text = '@Bob Brown';
    const body = { ...DRAFT, mentions: [AT_BOB], text };
    const opened = await sendFromBrowser(ALICE, board, { body, method: 'POST', path: '' });
    const thread = await readThread(opened);

    await addComment(sendFromBrowser, { board, thread }, { mentions: [AT_BOB], text });

    expect(await countMentions(BOB, board)).toBe(1);
    expect(await countMentions(ALICE, board)).toBeUndefined();

    await markRead(board, thread);
    await readChange(bob);
    await readChange(bob);
    await readChange(bob);

    expect(await countMentions(BOB, board)).toBeUndefined();
  });

  it('follows the next change also after the store refused that of another person', async () => {
    const board = 'branch:half-counted';
    const stub = env.BOARDS.getByName(board);
    const key = `unread-mentions/${BOB.sub}/${board}`;
    const thread = await openThread(board);

    await visitBoard(BOB, board);
    await editLast(board, thread, { mentions: [AT_BOB], text: '@Bob Brown' });

    await addComment(
      sendFromTool,
      { board, claims: DORA, thread },
      { agentName: 'Codex', text: 'Done.' },
    );

    await expect(runDurableObjectAlarm(stub)).rejects.toThrow('not valid');
    expect(await env.STORIES.head(key)).not.toBeNull();

    await markRead(board, thread);

    await expect(runDurableObjectAlarm(stub)).rejects.toThrow('not valid');

    expect(await env.STORIES.head(key)).toBeNull();
  });

  it('goes with its board', async () => {
    const board = 'branch:deleted-mention';
    const thread = await openThread(board);

    await visitBoard(BOB, board);

    await addComment(
      sendFromBrowser,
      { board, thread },
      { mentions: [AT_BOB], text: '@Bob Brown' },
    );

    await runDurableObjectAlarm(env.BOARDS.getByName(board));

    const key = `unread-mentions/${BOB.sub}/${board}`;

    expect(await env.STORIES.head(key)).not.toBeNull();

    await env.BOARDS.getByName(board).delete();

    expect(await env.STORIES.head(key)).toBeNull();
  });
});

describe('the agent of a person', () => {
  it('answers under its own name and that of the person, who gets a mark', async () => {
    const board = 'branch:agent-name';
    const thread = await openThread(board);
    const alice = await openBoard(ALICE, board);
    const body = { agentName: 'Claude Code', text: 'Done.' };
    const answer = await readThread(await addComment(sendFromTool, { board, thread }, body));

    expect(answer.comments.at(-1)).toMatchObject({
      author: { agentName: 'Claude Code', isAgent: true, name: 'Alice Adams' },
    });

    expect(await readChange(alice)).toMatchObject({ isUnread: true });
  });

  it('keeps its answer without a name that the server does not know', async () => {
    const board = 'branch:unknown-agent';
    const body = { agentName: 'Admin', text: 'Done.' };

    const answer = await readThread(
      await addComment(sendFromTool, { board, thread: await openThread(board) }, body),
    );

    const { author, text } = answer.comments.at(-1) ?? {};

    expect(author).toMatchObject({ isAgent: true, name: 'Alice Adams' });
    expect(author).not.toHaveProperty('agentName');
    expect(text).toBe('Done.');
  });

  it('has no name in a comment of the page', async () => {
    const board = 'branch:agent-name-page';
    const body = { agentName: 'Claude Code', text: 'It is me.' };

    const thread = await readThread(
      await addComment(sendFromBrowser, { board, thread: await openThread(board) }, body),
    );

    expect(thread.comments.at(-1)?.author).not.toHaveProperty('agentName');
  });

  it('shows the others where it works, for as long as the page of the person is there', async () => {
    const board = 'branch:agent-runs';
    const { alice, bob } = await openForBoth(board);
    const runs = [{ agentName: 'Claude Code', status: 'works', threadId: 3 } as const];

    alice.socket.send({ runs, type: 'agent-runs' });

    expect(await bob.socket.read()).toStrictEqual({ id: alice.id, runs, type: 'agent-runs' });

    await evictDurableObject(env.BOARDS.getByName(board), { webSockets: 'hibernate' });

    const later = await openBoard(OTHER_BOB, board);

    expect(later.participants.find(({ id }) => id === alice.id)).toMatchObject({ agentRuns: runs });

    await bob.socket.read();
    alice.socket.close();

    expect(await bob.socket.read()).toStrictEqual({ id: alice.id, type: 'left' });
  });

  it('has room for eight runs beside the longest place', async () => {
    const board = 'branch:many-agent-runs';
    const { alice, bob } = await openForBoth(board);

    const runs = Array.from({ length: MAX_RUNS }, (_run, index) => ({
      agentName: 'Claude Code' as const,
      status: 'works' as const,
      threadId: Number.MAX_SAFE_INTEGER - index,
    }));

    alice.socket.send({ place: 'x'.repeat(MAX_PLACE_LENGTH), type: 'look' });
    await bob.socket.read();
    alice.socket.send({ runs, type: 'agent-runs' });

    expect(await bob.socket.read()).toStrictEqual({ id: alice.id, runs, type: 'agent-runs' });
  });

  it('gives away nothing else about its work', async () => {
    const board = 'branch:agent-run-secrets';
    const { alice, bob } = await openForBoth(board);
    const run = { agentName: 'Codex', status: 'waits', step: 'Reads /secret', threadId: 3 };

    alice.socket.sendFrame(JSON.stringify({ runs: [run], type: 'agent-runs' }));

    expect(JSON.stringify(await bob.socket.read())).not.toContain('secret');
  });
});

it('keeps the comments of a board from before the mentions', async () => {
  const board = 'branch:before-mentions';
  const thread = await openThread(board);
  const stub = env.BOARDS.getByName(board);

  // What the tables were before the change.
  await runInDurableObject(stub, (_board, { storage }) => {
    storage.sql.exec(`
      DROP TABLE page_prints;
      DROP TABLE page_uses;
      DROP TABLE version_changes;
      DROP TABLE unread_comments;
      ALTER TABLE comments DROP COLUMN mentions;
      DELETE FROM _sql_schema_migrations WHERE id >= (SELECT max(id) - 4 FROM _sql_schema_migrations);
    `);
  });

  await evictDurableObject(stub);

  const list = await sendFromBrowser(ALICE, board, { method: 'GET', path: '' });

  expect(await list.json()).toStrictEqual({ next: null, threads: [thread] });

  await visitBoard(BOB, board);

  const body = { mentions: [AT_BOB], text: '@Bob Brown' };

  expect(await addComment(sendFromBrowser, { board, thread }, body)).toMatchObject({ ok: true });
});

it('forgets the people with their project', async () => {
  const board = 'forgotten:branch:main';

  await uploadVersion(CI, 'branch:main', { 'web/iframe.html': 'main' });
  await publishPage(board, 'one');
  await visitBoard(BOB, board);
  await env.BOARDS.getByName(board).delete();

  const response = await send(BOB, '/api/projects/forgotten', {
    headers: PAGE_HEADERS,
    method: 'DELETE',
  });

  expect(response).toMatchObject({ ok: true });
  expect(await listKeys('people/forgotten/')).toStrictEqual([]);
});
