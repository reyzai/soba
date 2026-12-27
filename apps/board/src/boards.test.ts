// @vitest-environment happy-dom
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, expect, it } from 'vitest';

import { findOpenBoard, readBoards } from './boards.ts';

const BOARDS_PATH = '/api/boards';

const MAIN = {
  commit: null,
  isInUse: false,
  name: 'branch:main',
  owner: null,
  ownerId: null,
  publishedAt: '2026-12-26T12:00:00.000Z',
  title: null,
  version: 'one',
};

const network = setupServer();

network.listen({ onUnhandledFrame: 'error' });

afterEach(() => {
  history.replaceState(null, '', '/');
  network.resetHandlers();
});

afterAll(() => {
  network.close();
});

it('finds no server where the address of the boards gives the page', async () => {
  network.use(http.get(BOARDS_PATH, () => HttpResponse.html('<!doctype html>')));

  expect(await readBoards()).toBeNull();
});

it('finds no server where nothing has the address of the boards', async () => {
  network.use(http.get(BOARDS_PATH, () => HttpResponse.text('', { status: 404 })));

  expect(await readBoards()).toBeNull();
});

it('opens the first board of the settings while the server has none', async () => {
  network.use(http.get(BOARDS_PATH, () => HttpResponse.json({ boards: [] })));

  expect(findOpenBoard((await readBoards()) ?? [])).toBe('branch:main');
});

it('opens the same board while the server gives no list', async () => {
  network.use(http.get(BOARDS_PATH, () => HttpResponse.json(null, { status: 500 })));

  expect(findOpenBoard((await readBoards()) ?? [])).toBe('branch:main');
});

it('opens the board of a link that the server does not list, and no other one in its place', async () => {
  const board = 'live:person-bob:0123456789abcdef';

  history.replaceState(null, '', `/?board=${encodeURIComponent(board)}`);
  network.use(http.get(BOARDS_PATH, () => HttpResponse.json({ boards: [MAIN] })));

  expect(findOpenBoard((await readBoards()) ?? [])).toBe(board);
});
