import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { PublishedBoard } from '#server/published-board.ts';

import { ALICE, BOARD, BOB, openRoom, server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { renderBoard, toBoard } from '#test/render/render-board.tsx';

const NOW = new Date('2026-12-28T12:00:00.000Z');
const MAIN = toBoard(BOARD);

const MENU: PublishedBoard = {
  ...toBoard('live:person-bob:0123456789abcdef'),
  newStateCount: 6,
  openCommentCount: 1,
  owner: BOB.name,
  ownerId: BOB.id,
  publishedAt: '2026-12-28T11:48:00.000Z',
  title: 'feat/new-menu',
};

function toBranch(name: string, publishedAt: string): PublishedBoard {
  return { ...toBoard(`branch:${name}`), publishedAt };
}

async function findSection(): Promise<HTMLElement> {
  return screen.findByRole('region', { name: 'Branches' });
}

function listRows(section: HTMLElement): readonly (string | null)[] {
  return within(section)
    .getAllByRole('link')
    .map(({ textContent }) => textContent);
}

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  await openRoom();
});

afterEach(() => {
  history.replaceState(null, '', '/');
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('shows the last three branches of the last 14 days, with what is new on them', async () => {
  renderBoard({
    boards: [
      MAIN,
      toBranch('feat/old', '2026-12-13T12:00:00.000Z'),
      toBranch('feat/one', '2026-12-27T12:00:00.000Z'),
      toBranch('feat/two', '2026-12-26T12:00:00.000Z'),
      toBranch('feat/three', '2026-12-25T12:00:00.000Z'),
      MENU,
    ],
  });

  expect(listRows(await findSection())).toStrictEqual([
    expect.stringMatching(/feat\/new-menu.*Bob Brown.*6 new.*12m ago.*1 open comment$/u),
    expect.stringMatching(/^feat\/one.*1d ago$/u),
    expect.stringMatching(/^feat\/two.*2d ago$/u),
  ]);
});

it('hides an old branch, unless somebody has it open', async () => {
  const old = toBranch('feat/old', '2026-12-13T12:00:00.000Z');

  renderBoard({ boards: [MAIN, old] });
  await screen.findByRole('button', { name: 'Branch: main' });

  expect(screen.queryByRole('region', { name: 'Branches' })).toBeNull();

  cleanup();
  renderBoard({ boards: [MAIN, { ...old, isInUse: true }] });

  expect(listRows(await findSection())).toStrictEqual([expect.stringMatching(/^feat\/old/u)]);
});

it('says nothing about the counts of a server that sends none', async () => {
  renderBoard({ boards: [MAIN, toBranch('feat/one', '2026-12-27T12:00:00.000Z')] });

  const [row] = listRows(await findSection());

  expect(row).not.toMatch(/ new|open comment/u);
});

it('marks the branch of another person until this one opened it', async () => {
  const own: PublishedBoard = {
    ...MENU,
    name: 'live:person-alice:0123456789abcdef',
    owner: ALICE.name,
    ownerId: ALICE.id,
    title: 'feat/own',
  };

  renderBoard({ boards: [MAIN, MENU, own] });

  const section = within(await findSection());

  expect(section.getByRole('link', { name: /feat\/new-menu.*Not opened yet/u })).toBeTruthy();
  expect(section.getAllByText('Not opened yet')).toHaveLength(1);

  cleanup();
  renderBoard({ boards: [MENU, MAIN] });
  await findSection();
  cleanup();
  renderBoard({ boards: [MAIN, MENU] });

  expect(within(await findSection()).queryByText('Not opened yet')).toBeNull();
});

it('leads into a branch and back to main', async () => {
  const openAddress = vi.spyOn(location, 'assign');

  renderBoard({ boards: [MAIN, MENU] });
  await user.click(within(await findSection()).getByRole('link', { name: /feat\/new-menu/u }));

  expect(String(openAddress.mock.lastCall?.[0])).toContain(encodeURIComponent(MENU.name));

  cleanup();
  renderBoard({ boards: [MENU, MAIN] });

  const section = within(await findSection());
  const row = section.getByRole('link', { name: /feat\/new-menu/u });

  expect(row.getAttribute('aria-current')).toBe('true');

  await user.click(section.getByRole('button', { name: 'Back to main' }));

  expect(String(openAddress.mock.lastCall?.[0])).toContain(encodeURIComponent(BOARD));
});

it('stays closed at the next visit, and then says whether a branch waits', async () => {
  renderBoard({ boards: [MAIN, MENU] });

  await user.click(
    within(await findSection()).getByRole('button', { expanded: true, name: 'Branches' }),
  );

  cleanup();
  renderBoard({ boards: [MAIN, MENU] });

  const section = within(await findSection());

  expect(section.getByRole('button', { expanded: false, name: /Not opened yet/u })).toBeTruthy();
  expect(section.queryByRole('link')).toBeNull();
});

it('shows a branch that somebody shared while the window was away', async () => {
  renderBoard({ boards: [MAIN] });
  await screen.findByRole('heading', { name: 'Members' });

  expect(screen.queryByRole('region', { name: 'Branches' })).toBeNull();

  server.use(http.get('/api/boards', () => HttpResponse.json({ boards: [MAIN, MENU] })));
  globalThis.dispatchEvent(new Event('focus'));

  await waitFor(async () => {
    expect(listRows(await findSection())).toHaveLength(1);
  });
});

it('opens the list of all branches when it does not show them all', async () => {
  const branches = ['one', 'two', 'three', 'four'].map((name) =>
    toBranch(name, '2026-12-27T12:00:00.000Z'),
  );

  renderBoard({ boards: [MAIN, ...branches] });
  await user.click(within(await findSection()).getByRole('button', { name: 'Show All' }));

  const menu = await screen.findByRole('dialog', { name: 'Branches' });

  expect(within(menu).getAllByRole('option')).toHaveLength(branches.length + 1);
});
