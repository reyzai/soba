import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';

import { BOARD, openRoom, server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { renderBoard, toBoard } from '#test/render/render-board.tsx';

const NOW = new Date('2026-12-27T12:00:00.000Z');

const BOARDS = [
  {
    commit: null,
    isInUse: false,
    name: 'live:person-bob:0123456789abcdef',
    owner: 'Bob Brown',
    ownerId: 'person-bob',
    publishedAt: '2026-12-27T09:00:00.000Z',
    title: 'feat/new-menu',
    version: 'one',
  },
  {
    commit: null,
    isInUse: true,
    name: 'live:person-carol:0123456789abcdef',
    owner: 'Carol Clark',
    ownerId: 'person-carol',
    publishedAt: '2026-12-27T11:55:00.000Z',
    title: 'feat/new-charts',
    version: 'one',
  },
  {
    commit: null,
    isInUse: false,
    name: BOARD,
    owner: null,
    ownerId: null,
    publishedAt: '2026-12-26T12:00:00.000Z',
    title: null,
    version: 'one',
  },
];

afterEach(() => {
  vi.useRealTimers();
});

it('lists main, then the live boards from new to old, with who works on what', async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  await openRoom();
  server.use(http.get('/api/boards', () => HttpResponse.json({ boards: BOARDS })));
  // The board knows only two boards from the time that it opened.
  renderBoard({ boards: [toBoard(BOARD), toBoard('branch:feat/old-menu')] });

  await user.click(await screen.findByRole('button', { name: /^Branch: main/u }));

  const carols = await screen.findByRole('option', { name: /Carol Clark/u });
  const options = within(screen.getByRole('listbox')).getAllByRole('option');

  expect(options.map(({ textContent }) => textContent)).toStrictEqual([
    expect.stringContaining('main'),
    expect.stringContaining('feat/new-charts'),
    expect.stringContaining('feat/new-menu'),
  ]);

  expect(carols.textContent).toContain('5m ago');
  expect(within(carols).getByText('In use')).toBeTruthy();
  expect(screen.getAllByText('In use')).toHaveLength(1);
});

it('shows whose board is open, also when the git branch of the person is main', async () => {
  const board = {
    ...toBoard('live:person-bob:fedcba9876543210'),
    owner: 'Bob Brown',
    ownerId: 'person-bob',
    title: 'main',
  };

  await openRoom();
  renderBoard({ boards: [board, toBoard(BOARD)] });

  const boardSwitch = await screen.findByRole('button', { name: 'Branch: main' });

  expect(boardSwitch.title).toBe('main\nBob Brown');
  expect(within(boardSwitch).getByText('Bob Brown')).toBeTruthy();
});
