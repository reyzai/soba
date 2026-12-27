import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

import { ALICE, ALICES_BOARD, CI, signAccessToken } from './access-token.ts';
import { requestSocket } from './board-socket.ts';
import { requestVersion, toBoardPath, toStoryUrl, uploadVersion } from './upload.ts';
import { BOARD_ORIGIN, PAGES_ORIGIN, send } from './worker-request.ts';

const OK = 200;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const MISDIRECTED_REQUEST = 421;

const BOARD = 'branch:pages-origin';

const SOCKET = `${toBoardPath(BOARD)}/socket`;

// What a browser says about a request of a story to the board. A page can change neither header.
const STORY_HEADERS = { origin: PAGES_ORIGIN, 'sec-fetch-site': 'same-site' };

describe('the hostname of the pages', () => {
  it('serves a story to a frame of the board only, in a process of its own', async () => {
    const id = await uploadVersion(CI, BOARD, { 'web/iframe.html': 'story' });
    const response = await send(ALICE, toStoryUrl(BOARD, id, 'web/iframe.html'));

    expect(response.status).toBe(OK);
    expect(await response.text()).toBe('story');

    expect(response.headers.get('content-security-policy')).toBe(`frame-ancestors ${BOARD_ORIGIN}`);

    expect(response.headers.get('x-frame-options')).toBeNull();
    expect(response.headers.get('origin-agent-cluster')).toBe('?1');
    expect(response.headers.get('cache-control')).toMatch(/^private,/u);
  });

  it.each([
    ['the page of the board', BOARD_ORIGIN, BOARD_ORIGIN],
    ['no other page', 'https://evil.example', null],
  ])('lets %s read a file, such as the index of a Storybook', async (_who, origin, allowed) => {
    const id = await uploadVersion(CI, BOARD, { 'web/index.json': '{"entries":{}}' });
    const headers = { origin, 'sec-fetch-site': 'same-site' };
    const response = await send(ALICE, toStoryUrl(BOARD, id, 'web/index.json'), { headers });

    expect(response.headers.get('access-control-allow-origin')).toBe(allowed);
    expect(response.headers.get('access-control-allow-credentials')).toBe('true');
    expect(response.headers.get('cross-origin-resource-policy')).toBe('same-site');
    expect(response.headers.get('vary')).toContain('Origin');
  });

  it('serves no file to a person who is not signed in', async () => {
    const id = await uploadVersion(CI, BOARD, { 'web/iframe.html': 'story' });
    const response = await exports.default.fetch(toStoryUrl(BOARD, id, 'web/iframe.html'));

    expect(response.status).toBe(UNAUTHORIZED);
  });

  it.each(['/', '/index.html', '/api/boards', SOCKET])('serves nothing at %s', async (path) => {
    const response = await send(ALICE, `${PAGES_ORIGIN}${path}`, {
      headers: { origin: PAGES_ORIGIN, upgrade: 'websocket' },
    });

    expect(response.status).toBe(NOT_FOUND);
    expect(response.webSocket).toBeNull();
  });
});

// A browser registers no service worker under a path with `%2F` or `%5C`, and many stories need one.
describe('the address of a version', () => {
  it.each([
    ['branch:main', 'branch%3Amain'],
    ['branch:feat/new-charts', 'branch%3Afeat%3Anew-charts'],
    ['branch:feat%2Fnew-charts', 'branch%3Afeat%252Fnew-charts'],
    ['branch:feat-new-charts', 'branch%3Afeat-new-charts'],
  ])('leads to the stories of %s alone, with no encoded slash', async (board, segment) => {
    const id = await uploadVersion(CI, board, { 'web/iframe.html': board });
    const address = `${PAGES_ORIGIN}/boards/${segment}/versions/${id}/web/iframe.html`;
    const response = await send(ALICE, address);

    expect(await response.text()).toBe(board);
    expect(toStoryUrl(board, id, 'web/iframe.html')).toBe(address);
  });

  it.each([
    ['a backslash', String.raw`branch:feat\new-charts`],
    ['a line break', 'branch:feat\nnew-charts'],
    ['a line separator', 'branch:feat\u2028new-charts'],
  ])('has no form for %s in the name of a branch', async (_title, board) => {
    const response = await requestVersion(CI, board, {});

    expect(response.status).toBe(NOT_FOUND);
  });
});

it('serves no story on the hostname of the board', async () => {
  const id = await uploadVersion(CI, BOARD, { 'web/iframe.html': 'story' });
  const { pathname } = new URL(toStoryUrl(BOARD, id, 'web/iframe.html'));
  const response = await send(ALICE, pathname);

  expect(response.status).toBe(NOT_FOUND);
});

it('answers on no other hostname', async () => {
  const response = await send(ALICE, 'https://other.example.com/');

  expect(response.status).toBe(MISDIRECTED_REQUEST);
});

describe('a story', () => {
  it.each([
    ['its own headers', STORY_HEADERS],
    ['no origin, as in a request without CORS', { 'sec-fetch-site': 'same-site' }],
    ['no fetch metadata', { origin: PAGES_ORIGIN }],
    ['an opaque origin, as in a sandbox', { origin: 'null', 'sec-fetch-site': 'cross-site' }],
  ])('reads and writes nothing with %s', async (_title, headers) => {
    const responses = await Promise.all([
      send(ALICE, '/api/boards', { headers }),
      send(ALICE, `${toBoardPath(ALICES_BOARD)}/versions`, {
        body: '{"files":{}}',
        headers,
        method: 'POST',
      }),
      send(CI, toBoardPath(BOARD), { headers, method: 'DELETE' }),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([FORBIDDEN, FORBIDDEN, FORBIDDEN]);
  });

  it('opens no socket', async () => {
    const response = await requestSocket(ALICE, BOARD, { ...STORY_HEADERS, upgrade: 'websocket' });

    expect(response.status).toBe(FORBIDDEN);
    expect(response.webSocket).toBeNull();
  });
});

it.each([
  ['the page of the board', { 'sec-fetch-site': 'same-origin' }],
  ['a tool, which sends no header of a browser', {}],
])('answers the API to %s', async (_title, headers) => {
  const response = await send(ALICE, '/api/boards', { headers });

  expect(response.status).toBe(OK);
});

// The logs of the Worker keep the address of each request, also of one to a board.
it('takes the person of a socket from the signed token, and from no part of the address', async () => {
  const identity = { expiresAt: Date.now() * 2, kind: 'person', person: { email: ALICE.email } };
  const query = new URLSearchParams({ identity: JSON.stringify(identity) });
  const board = env.BOARDS.getByName(BOARD);

  const forged = await board.fetch(`${BOARD_ORIGIN}/?${query.toString()}`, {
    headers: { upgrade: 'websocket' },
  });

  const signed = await board.fetch(BOARD_ORIGIN, {
    headers: { 'cf-access-jwt-assertion': await signAccessToken(ALICE), upgrade: 'websocket' },
  });

  expect(forged.status).toBe(UNAUTHORIZED);
  expect(forged.webSocket).toBeNull();
  expect(signed.webSocket).not.toBeNull();
});
