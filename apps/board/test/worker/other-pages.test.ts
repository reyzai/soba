import { describe, expect, it } from 'vitest';

import { THREAD_PAGE } from '#server/thread.ts';

import { ALICE } from './access-token.ts';
import { DRAFT, openThread, sendFromTool, toThreadsPath } from './thread-request.ts';
import { PAGES_ORIGIN, send } from './worker-request.ts';

const FORBIDDEN = 403;
const UNSUPPORTED_MEDIA_TYPE = 415;

const REPLY = JSON.stringify({ text: 'Hello' });

describe.each([
  ['same-site', { 'sec-fetch-site': 'same-site' }],
  ['cross-site', { 'sec-fetch-site': 'cross-site' }],
  ['foreign-origin', { origin: 'https://evil.example' }],
  ['pages-origin', { origin: PAGES_ORIGIN }],
])('a page that the browser calls %s', (name, headers) => {
  // The page acts with the sign-in of Alice, who wrote the thread. So only the check can refuse it.
  it('reads and changes no thread', async () => {
    const board = `branch:${name}`;
    const thread = await openThread(board);
    const threads = toThreadsPath(board);
    const threadPath = `${threads}/${String(thread.id)}`;
    const commentPath = `${threadPath}/comments/${String(thread.comments[0]?.id)}`;

    const responses = await Promise.all([
      send(ALICE, threads, { headers }),
      send(ALICE, threads, { body: JSON.stringify(DRAFT), headers, method: 'POST' }),
      send(ALICE, `${threadPath}/comments`, { body: REPLY, headers, method: 'POST' }),
      send(ALICE, commentPath, { body: REPLY, headers, method: 'PATCH' }),
      send(ALICE, threadPath, { body: '{"status":"resolved"}', headers, method: 'PATCH' }),
      send(ALICE, commentPath, { headers, method: 'DELETE' }),
    ]);

    const list = await sendFromTool(ALICE, board, { method: 'GET', path: '' });

    expect(responses.map(({ status }) => status)).toStrictEqual(responses.map(() => FORBIDDEN));
    expect(THREAD_PAGE.parse(await list.json()).threads).toStrictEqual([thread]);
  });

  it('gets no answer from an address without a route, so a new route is closed to it', async () => {
    const response = await send(ALICE, '/api/a-new-route', { headers });

    expect(response.status).toBe(FORBIDDEN);
  });
});

// A browser sends these types to another site without asking it first.
it.each(['text/plain', 'application/x-www-form-urlencoded', ''])(
  'takes no body of the type "%s"',
  async (type) => {
    const board = `branch:body-type-${String(type.length)}`;
    const thread = await openThread(board);

    const response = await send(ALICE, `${toThreadsPath(board)}/${String(thread.id)}/comments`, {
      body: REPLY,
      headers: { 'content-type': type },
      method: 'POST',
    });

    expect(response.status).toBe(UNSUPPORTED_MEDIA_TYPE);
    expect(await response.json()).toStrictEqual({ error: 'JSON_REQUIRED' });
  },
);
