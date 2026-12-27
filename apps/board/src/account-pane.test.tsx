import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PublishedBoard } from '#server/published-board.ts';

import { ALICE, BOARD, openRoom, server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { watchApp } from '#test/render/mac-app.ts';
import { openSettings } from '#test/render/open-settings.ts';
import { renderBoard, toBoard } from '#test/render/render-board.tsx';

const root = document.documentElement;

// The word between the date and the time comes from the operating system.
const SIGN_IN_END = /^Dec 28, 2026\D+13:05$/u;
const PUBLISH_TIME = /^Dec 27, 2026\D+11:30$/u;

const ACCOUNT = {
  email: 'alice@example.com',
  expiresAt: '2026-12-28T10:05:00.000Z',
  name: ALICE.name,
};

const PUBLISHED_BOARD: PublishedBoard = {
  ...toBoard(BOARD),
  commit: '3a59da2ea0c1d2e3f405162738495a6b7c8d9e0f',
  publishedAt: '2026-12-27T08:30:00.000Z',
};

function answerBoards(...boards: readonly PublishedBoard[]): void {
  server.use(http.get('/api/boards', () => HttpResponse.json({ boards })));
}

async function openAccount(boards?: readonly PublishedBoard[]): Promise<HTMLElement> {
  renderBoard(boards === undefined ? {} : { boards });
  await openSettings('Account');

  return screen.findByRole('tabpanel', { name: 'Account' });
}

// The value beside a word of the pane, or nothing where the pane has no such row.
function findValue(pane: HTMLElement, label: string): string | null {
  return within(pane).queryByText(label)?.nextElementSibling?.textContent ?? null;
}

beforeEach(async () => {
  vi.stubEnv('TZ', 'Europe/Istanbul');
  server.use(http.get('/api/account', () => HttpResponse.json(ACCOUNT)));
  answerBoards(PUBLISHED_BOARD);
  await openRoom();
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete root.dataset['appVersion'];
});

it('is the first pane, and the settings do not open on it', async () => {
  renderBoard();

  await openSettings();

  const tabs = await screen.findAllByRole('tab');

  expect(tabs[0]?.textContent).toBe('Account');
  expect(screen.getByRole('tab', { name: 'Appearance', selected: true })).toBeTruthy();
});

describe('A person who is signed in', () => {
  it('sees their own name, their email address and the end of the sign-in in their own time', async () => {
    const pane = await openAccount();

    expect(await within(pane).findByText(ALICE.name)).toBeTruthy();
    expect(within(pane).getByText(ACCOUNT.email)).toBeTruthy();
    expect(findValue(pane, 'Signed in until')).toMatch(SIGN_IN_END);
  });

  it('can sign out there, and hears that other tools take part in it', async () => {
    const pane = await openAccount();
    const button = await within(pane).findByRole('button', { name: 'Sign out' });

    expect(within(pane).getByText(/other tools behind the same sign-in/u).id).toBe(
      button.getAttribute('aria-describedby'),
    );
  });

  it('sees which board is open, when it was published and from which commit', async () => {
    const pane = await openAccount();

    await within(pane).findByText(ALICE.name);

    expect(findValue(pane, 'Address')).toBe(location.origin);
    expect(findValue(pane, 'Open board')).toBe('main');
    expect(findValue(pane, 'Last published')).toMatch(PUBLISH_TIME);
    expect(findValue(pane, 'Commit')).toBe('3a59da2');
  });

  it('sees no row for what the server does not know', async () => {
    answerBoards(toBoard(BOARD));

    const pane = await openAccount();

    await within(pane).findByText(ALICE.name);

    expect(findValue(pane, 'Open board')).toBe('main');
    expect(within(pane).queryByText('Commit')).toBeNull();
    expect(within(pane).queryByText('App version')).toBeNull();
  });

  it('hears that the account did not load, and still sees the board', async () => {
    server.use(http.get('/api/account', () => HttpResponse.json({}, { status: 500 })));

    const pane = await openAccount();

    expect(await within(pane).findByText(/Your account did not load/u)).toBeTruthy();
    expect(findValue(pane, 'Open board')).toBe('main');
    expect(within(pane).queryByText('Session')).toBeNull();
  });
});

describe('The Mac app', () => {
  it('tells its version, and asks before it ends its own session', async () => {
    watchApp();
    root.dataset['appVersion'] = '0.4.0';

    const pane = await openAccount();

    await within(pane).findByText(ALICE.name);

    expect(findValue(pane, 'App version')).toBe('0.4.0');
    expect(within(pane).getByText(/Your browser stays signed in/u)).toBeTruthy();

    await user.click(within(pane).getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('alertdialog', { name: 'Sign out on this Mac?' })).toBeTruthy();
  });
});

describe('A board on this computer', () => {
  it('says that nobody is signed in, and shows only the board', async () => {
    const pane = await openAccount([]);

    expect(within(pane).getByText(/Nobody is signed in/u)).toBeTruthy();
    expect(findValue(pane, 'Address')).toBe(location.origin);
    expect(within(pane).queryByText('Session')).toBeNull();
    expect(within(pane).queryByText('Open board')).toBeNull();
    expect(within(pane).queryByRole('button', { name: 'Sign out' })).toBeNull();
  });
});
