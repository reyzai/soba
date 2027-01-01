import type { MockInstance } from 'vitest';

import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { PublishedBoard } from '#server/published-board.ts';

import { ALICE, BOARD, BOB, server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { openPage, SHOP } from '#test/render/open-server-page.tsx';
import { answerBaseline, answerStories } from '#test/render/published-stories.ts';
import { toBoard } from '#test/render/render-board.tsx';

const NO_CONTENT = 204;
const VERSION = 'one';
const MAIN = { ...toBoard(BOARD), version: VERSION };

const OWN: PublishedBoard = {
  ...toBoard('live:person-alice:0123456789abcdef'),
  owner: ALICE.name,
  ownerId: ALICE.id,
  title: 'feat/own',
  version: VERSION,
};

const BOBS: PublishedBoard = {
  ...toBoard('live:person-bob:0123456789abcdef'),
  owner: BOB.name,
  ownerId: BOB.id,
  title: 'feat/new-menu',
  version: VERSION,
};

let openAddress: MockInstance<(address: string | URL) => void>;

function answerBoard({ name: board }: PublishedBoard): void {
  server.use(
    answerBaseline({ board, version: VERSION }, null),
    ...answerStories({ board, states: ['Full'], title: 'Settings/Members', version: VERSION }),
  );
}

async function openMenu(): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: /^Branch: /u }));

  return screen.findByRole('dialog', { name: 'Branches' });
}

// Goes from main to the board, and opens the menu there.
async function openBoardMenu(board: PublishedBoard): Promise<HTMLElement> {
  answerBoard(MAIN);
  answerBoard(board);
  await openPage([SHOP], [MAIN, OWN, BOBS]);

  const label = board.title ?? 'main';

  await user.click(within(await openMenu()).getByRole('option', { name: new RegExp(label, 'u') }));
  await screen.findByRole('button', { name: new RegExp(`^Branch: ${label}`, 'u') });

  return openMenu();
}

async function askToDelete(): Promise<HTMLElement> {
  const menu = await openBoardMenu(OWN);

  await user.click(await within(menu).findByRole('button', { name: 'Delete this board…' }));

  return screen.findByRole('alertdialog', { name: 'Delete the board of “feat/own”?' });
}

beforeEach(() => {
  openAddress = vi.spyOn(location, 'assign');
});

afterEach(() => {
  history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

it('deletes the open board of this person after a question, and opens main in its place', async () => {
  const deleted: string[] = [];

  server.use(
    http.delete('/api/boards/:board', ({ params }) => {
      deleted.push(String(params['board']));

      return new HttpResponse(null, { status: NO_CONTENT });
    }),
  );

  const question = await askToDelete();

  expect(question.textContent).toContain('with its comments');
  expect(deleted).toStrictEqual([]);

  await user.click(within(question).getByRole('button', { name: 'Delete board' }));

  expect(await screen.findByRole('button', { name: /^Branch: main/u })).toBeTruthy();
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(openAddress).not.toHaveBeenCalled();

  expect(deleted).toStrictEqual([OWN.name]);
});

it('keeps the board open when the server does not answer', async () => {
  server.use(http.delete('/api/boards/:board', () => HttpResponse.error()));

  const question = await askToDelete();

  await user.click(within(question).getByRole('button', { name: 'Delete board' }));

  expect(await screen.findByText('The server did not answer. Try again.')).toBeTruthy();
  expect(openAddress).not.toHaveBeenCalled();
});

it.each([
  ['of another person', BOBS],
  ['that CI published', MAIN],
])('offers no deletion on a board %s', async (_title, board) => {
  const menu = await openBoardMenu(board);

  expect(within(menu).queryByRole('button', { name: 'Delete this board…' })).toBeNull();
});
