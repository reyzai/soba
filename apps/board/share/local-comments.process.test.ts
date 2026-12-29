import type { IncomingMessage } from 'node:http';

import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { get, request } from 'node:http';
import { userInfo } from 'node:os';
import { json, text } from 'node:stream/consumers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { ServerMessage } from '#server/board-messages.ts';
import type { Thread } from '#server/thread.ts';
import type { WatchingCommand } from '#test/share/share-command.fixture.ts';

import { SERVER_MESSAGE } from '#server/board-messages.ts';
import { THREAD, THREAD_PAGE } from '#server/thread.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const OK = 200;
const CREATED = 201;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONTENT_TOO_LARGE = 413;
const UNSUPPORTED_MEDIA_TYPE = 415;
const UNPROCESSABLE_CONTENT = 422;

// The list of the threads, a new one, and the end of it.
const EXPECTED_EVENTS = 3;

// More than the board takes.
const BODY_LENGTH = 70_000;
const LONG_TEXT = 'a'.repeat(BODY_LENGTH);

const THREADS = '/api/boards/this-mac/threads';
const PERSON = 'Ada Byron';

const DRAFT = {
  anchor: null,
  place: '{"screen":"Shop / Cart","state":"Empty"}',
  point: { x: 12.5, y: 48 },
  text: 'Too low',
};

const ANSWER = z.strictObject({ thread: THREAD });

type Headers = Readonly<Record<string, string>>;

interface SentRequest {
  readonly body?: object;
  readonly headers?: Headers;
  readonly method?: string;
  readonly path?: string;
}

interface Answer {
  readonly body: unknown;
  readonly status: number | undefined;
}

let workspace: Workspace;
let command: WatchingCommand;
let port: string;

async function start(): Promise<void> {
  command = await workspace.startBoard(['web']);
  const line = await command.readLines('Your board: ');

  port = line.split(':').at(-1) ?? '';
}

// A tool sends no header of a browser. A `fetch` could not name another host.
async function sendFromTool({
  body,
  headers = {},
  method = 'GET',
  path = '',
}: SentRequest = {}): Promise<Answer> {
  const sent = request(`http://localhost:${port}${THREADS}${path}`, {
    headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
    method,
  });

  const { promise, resolve } = Promise.withResolvers<IncomingMessage>();

  sent.on('response', resolve);
  sent.end(body === undefined ? undefined : JSON.stringify(body));

  const response = await promise;
  const { headers: received, statusCode: status } = response;
  const isJson = received['content-type']?.startsWith('application/json') ?? false;

  return { body: await (isJson ? json(response) : text(response)), status };
}

async function sendFromPage({ headers, ...options }: SentRequest): Promise<Answer> {
  return sendFromTool({
    ...options,
    headers: { origin: `http://localhost:${port}`, 'sec-fetch-site': 'same-origin', ...headers },
  });
}

async function openThread(comment = DRAFT.text): Promise<Thread> {
  const { body } = await sendFromPage({ body: { ...DRAFT, text: comment }, method: 'POST' });

  return ANSWER.parse(body).thread;
}

async function openStream(headers: Headers = {}): Promise<IncomingMessage> {
  const { promise, resolve } = Promise.withResolvers<IncomingMessage>();

  get(`http://localhost:${port}/builds`, { headers }, resolve);

  return promise;
}

// The next comment events of an open board.
async function readMessages(
  stream: IncomingMessage,
  count: number,
): Promise<readonly ServerMessage[]> {
  const events = await text(stream.take(count));

  return [...events.matchAll(/^event: comment\ndata: (?<message>.*)\n\n/gmu)].map(({ groups }) =>
    SERVER_MESSAGE.parse(JSON.parse(groups?.['message'] ?? '')),
  );
}

async function listThreads(): Promise<readonly Thread[]> {
  const { body } = await sendFromTool();

  return THREAD_PAGE.parse(body).threads;
}

beforeEach(async () => {
  workspace = await Workspace.create('feat/cart');

  await workspace.addApp('web', 'web, first');
  await workspace.runGit('config', 'user.name', PERSON);
  await start();
});

afterEach(async () => {
  await workspace.remove();
});

describe('A person at the board of this Mac', () => {
  it('opens a thread under their Git name, answers, resolves and opens it again', async () => {
    const opened = await sendFromPage({ body: DRAFT, method: 'POST' });
    const { thread } = ANSWER.parse(opened.body);

    expect(opened.status).toBe(CREATED);

    expect(thread).toMatchObject({
      comments: [{ author: { isAgent: false, kind: 'person', name: PERSON }, text: 'Too low' }],
      place: DRAFT.place,
      point: DRAFT.point,
      status: 'open',
    });

    const path = `/${thread.id}`;
    const reply = { body: { text: 'Lower' }, method: 'POST', path: `${path}/comments` };
    const replied = await sendFromPage(reply);
    const resolved = await sendFromPage({ body: { status: 'resolved' }, method: 'PATCH', path });
    const reopened = await sendFromPage({ body: { status: 'open' }, method: 'PATCH', path });

    expect(replied).toMatchObject({ body: { thread: { comments: [{}, { text: 'Lower' }] } } });
    expect(resolved).toMatchObject({ body: { thread: { status: 'resolved' } }, status: OK });
    expect(reopened).toMatchObject({ body: { thread: { status: 'open' } }, status: OK });
  });

  it('changes a comment, and deletes the thread with its first one', async () => {
    const { comments, id } = await openThread();
    const path = `/${id}/comments/${comments[0]?.id}`;

    await sendFromPage({ body: { text: 'Too high' }, method: 'PATCH', path });

    expect(await listThreads()).toMatchObject([{ comments: [{ text: 'Too high' }] }]);
    expect(await sendFromPage({ method: 'DELETE', path })).toMatchObject({ status: NO_CONTENT });
    expect(await listThreads()).toStrictEqual([]);
  });

  it('writes one comment with a request that arrives twice', async () => {
    const body = { ...DRAFT, requestId: randomUUID() };

    const first = await sendFromPage({ body, method: 'POST' });
    const second = await sendFromPage({ body, method: 'POST' });

    expect(second).toStrictEqual(first);
    expect(await listThreads()).toHaveLength(1);
  });

  it('finds the threads again after a new start and a clean install', async () => {
    const thread = await openThread();

    await command.stop();
    await rm(workspace.toPath('node_modules/.cache'), { force: true, recursive: true });
    await start();

    expect(await listThreads()).toStrictEqual([thread]);
  });

  it('has the name of the computer when Git knows none', async () => {
    await command.stop();
    await workspace.runGit('config', '--unset', 'user.name');
    await start();

    const { comments } = await openThread();

    expect(comments).toMatchObject([{ author: { name: userInfo().username } }]);
  });
});

it('sends the threads to each open board, and then each change', async () => {
  const before = await openThread('Before');
  const streams = await Promise.all([openStream(), openStream()]);

  const thread = await openThread('After');
  const path = `/${thread.id}/comments/${thread.comments[0]?.id}`;

  await sendFromPage({ method: 'DELETE', path });

  const messages = await Promise.all(
    streams.map(async (stream) => readMessages(stream, EXPECTED_EVENTS)),
  );

  const expected = [
    { next: null, threads: [before], type: 'threads' },
    { thread, type: 'thread' },
    { id: thread.id, type: 'thread-deleted' },
  ];

  expect(messages).toStrictEqual([expected, expected]);
});

describe('A mention', () => {
  it('can name an agent, which stays with the comment', async () => {
    const mentions = [{ kind: 'agent', name: 'Claude Code', start: 0 }];
    const body = { ...DRAFT, mentions, text: '@Claude Code move it up' };

    await sendFromPage({ body, method: 'POST' });

    expect(await listThreads()).toMatchObject([{ comments: [{ mentions, text: body.text }] }]);
  });

  it('cannot name a person, because nobody else is on this board', async () => {
    const { comments, id } = await openThread();
    const mentions = [{ id: 'this-mac', kind: 'person', name: PERSON, start: 0 }];
    const body = { mentions, text: `@${PERSON}` };
    const path = `/${id}/comments`;

    const answers = await Promise.all([
      sendFromPage({ body: { ...DRAFT, ...body }, method: 'POST' }),
      sendFromPage({ body, method: 'POST', path }),
      sendFromPage({ body, method: 'PATCH', path: `${path}/${comments[0]?.id}` }),
    ]);

    expect(answers).toStrictEqual(
      answers.map(() => ({ body: { error: 'UNKNOWN_PERSON' }, status: UNPROCESSABLE_CONTENT })),
    );
  });
});

it('marks the thread that an agent answered, until the person looks at it', async () => {
  const { id } = await openThread();
  const body = { agentName: 'Claude Code', text: 'Done' };
  const path = `/${id}/comments`;

  await sendFromTool({ body, method: 'POST', path });

  const [marked] = await readMessages(await openStream(), 1);
  const stream = await openStream();
  const read = await sendFromPage({ method: 'POST', path: `/${id}/read` });
  const [, changed] = await readMessages(stream, 2);
  const [later] = await readMessages(await openStream(), 1);

  expect(marked).toMatchObject({
    threads: [{ comments: [{}, { author: { agentName: 'Claude Code', isAgent: true } }] }],
    unreadThreadIds: [id],
  });

  expect(read.status).toBe(NO_CONTENT);
  expect(changed).toMatchObject({ thread: { id }, type: 'thread' });
  expect(changed).not.toHaveProperty('isUnread');
  expect(later).not.toHaveProperty('unreadThreadIds');
});

describe('An agent', () => {
  it('reads, answers with its mark and resolves', async () => {
    const { id } = await openThread();
    const comments = `/${id}/comments`;
    const replied = await sendFromTool({ body: { text: 'Done' }, method: 'POST', path: comments });
    const resolve = { body: { status: 'resolved' }, method: 'PATCH', path: `/${id}` };

    expect(replied.status).toBe(CREATED);
    expect(await sendFromTool(resolve)).toMatchObject({ status: OK });

    expect(await listThreads()).toMatchObject([
      { comments: [{}, { author: { isAgent: true, name: PERSON }, text: 'Done' }] },
    ]);
  });

  it('opens no thread, and changes and deletes no comment', async () => {
    const thread = await openThread();
    const path = `/${thread.id}/comments/${thread.comments[0]?.id}`;

    const answers = await Promise.all([
      sendFromTool({ body: DRAFT, method: 'POST' }),
      sendFromTool({ body: { text: 'New' }, method: 'PATCH', path }),
      sendFromTool({ method: 'DELETE', path }),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual([FORBIDDEN, FORBIDDEN, FORBIDDEN]);
    expect(await listThreads()).toStrictEqual([thread]);
  });
});

describe('A page that is not the board', () => {
  it.each([
    ['a website', { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }],
    ['a website without its origin', { 'sec-fetch-site': 'cross-site' }],
    ['another program of this Mac', { origin: 'http://localhost:1' }],
  ])('reads and changes nothing from %s', async (_name, headers) => {
    const thread = await openThread();
    const path = `/${thread.id}`;

    const answers = await Promise.all([
      sendFromTool({ headers }),
      sendFromTool({ body: DRAFT, headers, method: 'POST' }),
      sendFromTool({ body: { text: 'Hi' }, headers, method: 'POST', path: `${path}/comments` }),
      sendFromTool({ body: { status: 'resolved' }, headers, method: 'PATCH', path }),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual(answers.map(() => FORBIDDEN));
    expect(await listThreads()).toStrictEqual([thread]);
  });

  it('reads and changes nothing from a frame, at the address of the board or at its own', async () => {
    const thread = await openThread();
    const host = `pages.localhost:${port}`;
    const headers = { origin: `http://${host}`, 'sec-fetch-site': 'same-site' };
    const own = { host, origin: `http://${host}`, 'sec-fetch-site': 'same-origin' };

    const answers = await Promise.all([
      sendFromTool({ body: DRAFT, headers, method: 'POST' }),
      sendFromTool({ headers: own }),
      sendFromTool({ body: DRAFT, headers: own, method: 'POST' }),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual([FORBIDDEN, NOT_FOUND, NOT_FOUND]);
    expect(await listThreads()).toStrictEqual([thread]);
  });

  it('gets no comment from the stream of the board', async () => {
    const { statusCode } = await openStream({ origin: `http://pages.localhost:${port}` });

    expect(statusCode).toBe(FORBIDDEN);
  });
});

it('refuses a long body without a length, and goes on after a request that no browser sends', async () => {
  const body = { ...DRAFT, text: LONG_TEXT };
  const headers = { 'transfer-encoding': 'chunked' };

  expect(await sendFromPage({ body, headers, method: 'POST' })).toMatchObject({
    status: CONTENT_TOO_LARGE,
  });

  expect(await sendFromTool({ method: 'TRACE' })).toMatchObject({ status: BAD_REQUEST });
  expect(await listThreads()).toStrictEqual([]);
});

it.each([
  ['no JSON', { body: DRAFT, headers: { 'content-type': 'text/plain' } }, UNSUPPORTED_MEDIA_TYPE],
  ['more than a comment needs', { body: { ...DRAFT, text: LONG_TEXT } }, CONTENT_TOO_LARGE],
])('refuses a body that is %s', async (_name, sent, status) => {
  expect(await sendFromPage({ ...sent, method: 'POST' })).toMatchObject({ status });
  expect(await listThreads()).toStrictEqual([]);
});
