import type { MockInstance } from 'vitest';

import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { PublishedBoard } from '#server/published-board.ts';

import { ALICE, BOARD, BOB, openRoom, sendToBoard, server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { openPage, SHOP } from '#test/render/open-server-page.tsx';
import { answerBaseline, answerStories } from '#test/render/published-stories.ts';
import { renderBoard, toBoard } from '#test/render/render-board.tsx';
import { toThread } from '#test/render/threads.ts';

import { dropDraft, saveDraft } from './drafts.ts';

const NOW = new Date('2026-12-28T12:00:00.000Z');
const VERSION = 'one';
const MAIN = { ...toBoard(BOARD), version: VERSION };

const MENU: PublishedBoard = {
  ...toBoard('live:person-bob:0123456789abcdef'),
  owner: BOB.name,
  ownerId: BOB.id,
  publishedAt: '2026-12-28T11:48:00.000Z',
  title: 'feat/new-menu',
  version: VERSION,
};

const OWN: PublishedBoard = {
  ...MENU,
  name: 'live:person-alice:0123456789abcdef',
  owner: ALICE.name,
  ownerId: ALICE.id,
  title: 'feat/own',
};

const OLD: PublishedBoard = {
  ...toBoard('branch:feat/old'),
  publishedAt: '2026-12-13T12:00:00.000Z',
};

let openAddress: MockInstance<(address: string | URL) => void>;

function answerBoard({ name: board }: PublishedBoard, states: readonly string[]): void {
  server.use(
    answerBaseline({ board, version: VERSION }, null),
    ...answerStories({ board, states, title: 'Settings/Members', version: VERSION }),
  );
}

async function openMenu(): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: /^Branch: main/u }));

  return screen.findByRole('dialog', { name: 'Branches' });
}

async function pickMenuBranch(): Promise<void> {
  const menu = await openMenu();

  await user.click(within(menu).getByRole('option', { name: /feat\/new-menu/u }));
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  openAddress = vi.spyOn(location, 'assign');
});

afterEach(() => {
  history.replaceState(null, '', '/');
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('marks the new branches of the others until this person opens them', async () => {
  await openRoom();
  renderBoard({ boards: [MAIN, MENU, OWN, OLD] });

  expect(await screen.findByRole('button', { name: 'Branch: main, new work' })).toBeTruthy();

  const menu = await openMenu();

  expect(within(menu).getAllByText('Not opened yet')).toHaveLength(1);

  expect(
    within(menu).getByRole('option', { name: /feat\/new-menu.*Not opened yet/u }),
  ).toBeTruthy();
});

it('opens a branch and goes back to main without a load of the page', async () => {
  answerBoard(MAIN, ['Full', 'Empty']);
  answerBoard(MENU, ['Full', 'Invited']);
  await openPage([SHOP], [MAIN, MENU]);

  const heading = await screen.findByRole('heading', { name: 'Members' });

  await sendToBoard({ thread: toThread({ id: 72, state: 'Full' }), type: 'thread' });

  expect(await screen.findAllByRole('link', { name: /1 open comment/u })).not.toHaveLength(0);

  await pickMenuBranch();

  expect(await screen.findAllByRole('link', { name: 'Invited' })).not.toHaveLength(0);
  expect(await screen.findByRole('button', { name: 'Branch: feat/new-menu' })).toBeTruthy();
  expect(new URLSearchParams(location.search).get('board')).toBe(MENU.name);
  expect(heading.isConnected).toBe(true);
  expect(screen.queryAllByRole('link', { name: /1 open comment/u })).toHaveLength(0);

  act(() => {
    history.replaceState(null, '', '/');
    globalThis.dispatchEvent(new PopStateEvent('popstate'));
  });

  expect(await screen.findAllByRole('link', { name: 'Empty' })).not.toHaveLength(0);
  expect(await screen.findByRole('button', { name: 'Branch: main' })).toBeTruthy();
  expect(openAddress).not.toHaveBeenCalled();
});

it('opens a branch also when the person goes to another page meanwhile', async () => {
  const answer = Promise.withResolvers<undefined>();

  answerBoard(MAIN, ['Full', 'Empty']);
  answerBoard(MENU, ['Full', 'Invited']);
  await openPage([SHOP], [MAIN, MENU]);

  server.use(
    http.get('/api/boards', async () => {
      await answer.promise;

      return HttpResponse.json({ boards: [MAIN, MENU] });
    }),
  );

  await pickMenuBranch();
  await screen.findByLabelText('Opening the branch');

  act(() => {
    globalThis.dispatchEvent(new PopStateEvent('popstate'));
  });

  answer.resolve(undefined);

  expect(await screen.findAllByRole('link', { name: 'Invited' })).not.toHaveLength(0);
  expect(new URLSearchParams(location.search).get('board')).toBe(MENU.name);
});

it.each([
  {
    boards: [MAIN, { ...MENU, version: null }],
    name: 'has no pages any more',
    text: /deleted it/u,
  },
  { boards: [MAIN], name: 'is gone', text: /deleted it/u },
  { boards: [], name: 'the server does not list', text: /did not give its pages/u },
])('keeps the open branch, and says why, when the picked one $name', async ({ boards, text }) => {
  answerBoard(MAIN, ['Full', 'Empty']);
  await openPage([SHOP], [MAIN, MENU]);

  const heading = await screen.findByRole('heading', { name: 'Members' });
  const sidebar = screen.getByRole('navigation', { name: 'Screens' });
  const menu = await openMenu();
  const option = within(menu).getByRole('option', { name: /feat\/new-menu/u });

  server.use(http.get('/api/boards', () => HttpResponse.json({ boards })));
  await user.click(option);

  const note = await screen.findByRole('alertdialog', { name: '“feat/new-menu” did not open' });

  expect(note.textContent).toMatch(text);

  await user.click(within(note).getByRole('button', { name: 'Close' }));

  expect(heading.isConnected).toBe(true);
  expect(sidebar.isConnected).toBe(true);
  expect(openAddress).not.toHaveBeenCalled();
});

it('lists no branch without pages', async () => {
  await openPage([SHOP], [MAIN, { ...MENU, version: null }, OWN]);

  const options = within(await openMenu()).getAllByRole('option');

  expect(options).toHaveLength(2);
  expect(screen.queryByRole('option', { name: /feat\/new-menu/u })).toBeNull();
});

it('loads the page while a comment is not sent, so the browser asks first', async () => {
  answerBoard(MENU, ['Full']);
  await openPage([SHOP], [MAIN, MENU]);
  saveDraft('reply-7', { mentions: [], text: 'Wait' });
  await pickMenuBranch();

  await waitFor(() => {
    expect(openAddress).toHaveBeenCalledOnce();
  });

  dropDraft('reply-7');
});

it('shows a branch that somebody shared while the window was away', async () => {
  await openRoom();
  renderBoard({ boards: [MAIN] });
  await screen.findByRole('heading', { name: 'Members' });

  expect(screen.queryByRole('button', { name: /^Branch:/u })).toBeNull();

  server.use(http.get('/api/boards', () => HttpResponse.json({ boards: [MAIN, MENU] })));
  globalThis.dispatchEvent(new Event('focus'));

  expect(await screen.findByRole('button', { name: 'Branch: main, new work' })).toBeTruthy();
});
