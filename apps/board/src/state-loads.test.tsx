import { act, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { closeRoom, openRoom, sendToBoard, server } from '#test/render/board-server.ts';
import { readFullViewCard } from '#test/render/browser-screen.ts';
import { openThread, user, waitForFocus } from '#test/render/commands.ts';
import { answerSignIn, watchApp } from '#test/render/mac-app.ts';
import {
  failPage,
  findFrame,
  loadInOrder,
  loadPage,
  openBoard,
  renderBoard,
} from '#test/render/render-board.tsx';
import { TEAMMATE, toTeammateMessage } from '#test/render/teammate.ts';
import { toThread } from '#test/render/threads.ts';

import { openPin, toPinName } from './open-comment.ts';
import { room } from './room.ts';

const REST_MS = 1000;
const TOKEN_EXPIRED = 3000;

// Longer than a story may take to load.
const LONG_BREAK_MS = 60_000;

const PAGE_SIZE = 100;
const IN_VIEW = new DOMRect(0, 0, PAGE_SIZE, PAGE_SIZE);
const OUT_OF_VIEW = new DOMRect(-innerWidth, 0, PAGE_SIZE, PAGE_SIZE);
const FAR_OUT_OF_VIEW = new DOMRect(-innerWidth * 2, 0, PAGE_SIZE, PAGE_SIZE);

// The first state stands at the start of the canvas.
const USED_AREA = { height: PAGE_SIZE, width: PAGE_SIZE, x: 0, y: 0 };
const EMPTY_AREA = { ...USED_AREA, x: -PAGE_SIZE * 2 };

const PAGE_LIMIT = 10;
const THREAD_ID = 54;

const NAMES = Array.from({ length: PAGE_LIMIT + 2 }, (_name, index) => `State ${String(index)}`);
const [USED = '', OTHER = ''] = NAMES;
const FIRST_EMPTY = NAMES[PAGE_LIMIT] ?? '';

function getBoundingClientRect(this: HTMLIFrameElement): DOMRect {
  if (this.title === USED) {
    return FAR_OUT_OF_VIEW;
  }

  return this.title === OTHER ? OUT_OF_VIEW : IN_VIEW;
}

async function openFullBoard(stateCount: number): Promise<void> {
  renderBoard({
    states: NAMES.slice(0, stateCount).map((name) => ({ hasPresses: false, name })),
  });

  await loadInOrder(NAMES.slice(0, PAGE_LIMIT));
}

// Moves two pages out of view, so one of them gives its place to the empty page.
async function findUnloadedPage(): Promise<string | undefined> {
  Object.defineProperty(HTMLIFrameElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: getBoundingClientRect,
  });

  globalThis.dispatchEvent(new HashChangeEvent('hashchange'));

  return waitFor(() => {
    vi.advanceTimersByTime(REST_MS);

    const unloaded = [USED, OTHER].find((name) => findFrame(name).src === '');

    expect(unloaded).toBeDefined();

    return unloaded;
  });
}

// The clock runs on, and a test can move it. React and the canvas read it too, so it never goes back
// between two tests.
beforeAll(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['performance'] });
});

afterAll(() => {
  vi.useRealTimers();
});

afterEach(() => {
  Reflect.deleteProperty(HTMLIFrameElement.prototype, 'getBoundingClientRect');
  room.stopFollow();
});

it.each([
  [1, '1 page is empty, to save memory. Zoom in or move to load it.'],
  [2, '2 pages are empty, to save memory. Zoom in or move to load them.'],
])('says why %i of the pages in view is empty', async (emptyCount, note) => {
  await openFullBoard(PAGE_LIMIT + emptyCount);

  expect(await screen.findByText(note)).toBeDefined();
  expect(findFrame(FIRST_EMPTY).src).toBe('');

  await waitFor(() => {
    expect(findFrame(FIRST_EMPTY).closest('article')?.getAttribute('aria-busy')).toBe('false');
  });
});

it('lets go of a page that a new build removes, and keeps the channel of the new one', async () => {
  const { full, publish } = await openBoard();

  await publish();

  const next = await loadPage('Full');

  await waitFor(() => {
    expect(full.isClosed()).toBe(true);
  });

  expect(next.isClosed()).toBe(false);
});

describe('A page out of view of a full board', () => {
  it('stays while its thread is open', async () => {
    await openRoom([toThread({ id: 51, state: USED })]);
    await openFullBoard(PAGE_LIMIT + 1);
    await openThread('Wrong colour');

    expect(await findUnloadedPage()).toBe(OTHER);
  });

  it('stays while it has a reply that nobody sent', async () => {
    await openRoom([toThread({ id: 52, state: USED })]);
    await openFullBoard(PAGE_LIMIT + 1);
    await user.type(await openThread('Wrong colour'), 'Which one');
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('textbox', { name: 'Reply' })).toBeNull();
    });

    expect(await findUnloadedPage()).toBe(OTHER);
  });

  it('stays while a follower of this person has it on their screen', async () => {
    await openRoom();
    await openFullBoard(PAGE_LIMIT + 1);
    await sendToBoard(toTeammateMessage({ area: EMPTY_AREA, fullScreenCard: USED }));
    await sendToBoard({ followerIds: [TEAMMATE.id], type: 'followed' });

    expect(await findUnloadedPage()).toBe(OTHER);
  });

  it('stays while the person whom this one follows has it on their screen', async () => {
    await openRoom();
    await openFullBoard(PAGE_LIMIT + 1);
    await sendToBoard(toTeammateMessage({ area: USED_AREA, fullScreenCard: null }));

    act(() => {
      room.follow(TEAMMATE.id);
    });

    expect(await findUnloadedPage()).toBe(OTHER);
  });
});

it('gives a page its own origin and its windows, but not the place of the board', async () => {
  const { full } = await openBoard();
  const allowed = full.frame.getAttribute('sandbox')?.split(' ');

  expect(allowed).toStrictEqual(
    expect.arrayContaining(['allow-popups', 'allow-same-origin', 'allow-scripts']),
  );

  expect(allowed?.filter((token) => token.startsWith('allow-top-navigation'))).toStrictEqual([]);
});

it('loads the page of an open comment while the person writes', async () => {
  await openRoom([toThread({ id: 53, state: 'Menu' })]);

  renderBoard({
    states: [
      { hasPresses: false, name: 'Full' },
      { hasPresses: true, name: 'Menu' },
    ],
  });

  // A key holds the page with presses back for a moment.
  await user.keyboard('c');
  await loadPage('Full');
  await waitForFocus(await openThread('Wrong colour'));
  vi.advanceTimersByTime(REST_MS);

  await waitFor(() => {
    expect(findFrame('Menu').src).not.toBe('');
  });
});

it('loads a story with presses after the end of the full view', async () => {
  renderBoard({
    states: [
      { hasPresses: false, name: 'Full' },
      { hasPresses: true, name: 'Menu' },
    ],
  });

  // A story with presses waits while the person uses the keys, so it does not start before the full view.
  await user.keyboard('{Shift}');
  await loadPage('Full');
  await user.keyboard('f');

  await waitFor(() => {
    expect(readFullViewCard()).toBe('Full');
  });

  vi.advanceTimersByTime(REST_MS);

  expect(findFrame('Menu').src).toBe('');

  await user.keyboard('{Escape}');
  vi.advanceTimersByTime(REST_MS);

  await waitFor(() => {
    expect(findFrame('Menu').src).not.toBe('');
  });
});

it('loads an empty page as soon as its comment opens', async () => {
  await openRoom([toThread({ id: THREAD_ID, state: FIRST_EMPTY })]);
  await openFullBoard(PAGE_LIMIT + 1);
  // The board counts the empty pages in the last look at its pages.
  await screen.findByText('1 page is empty, to save memory. Zoom in or move to load it.');

  act(() => {
    openPin(toPinName(THREAD_ID));
  });

  await waitFor(() => {
    expect(findFrame(FIRST_EMPTY).src).not.toBe('');
  });
});

it('leaves the pages as they are after a new build of another Storybook', async () => {
  const { publishOther } = await openBoard();

  await publishOther();

  expect(document.querySelector('[data-loading]')).toBeNull();
});

it('loads the pages again that a session left without an end, and no other ones', async () => {
  watchApp();
  await openRoom();

  renderBoard({
    states: [
      { hasPresses: false, name: 'Full' },
      { hasPresses: false, name: 'Broken' },
      { hasPresses: false, name: 'Empty' },
      { hasPresses: true, name: 'Menu' },
    ],
  });

  await loadPage('Full');
  await failPage('Broken');

  const [full, broken, empty] = ['Full', 'Broken', 'Empty'].map((name) => findFrame(name));

  await closeRoom(TOKEN_EXPIRED);
  vi.advanceTimersByTime(LONG_BREAK_MS);
  await user.click(await screen.findByRole('button', { name: 'Sign in' }));

  expect(screen.getAllByText('This story failed')).toHaveLength(1);
  expect(findFrame('Menu').src).toBe('');

  server.resetHandlers();
  answerSignIn(null);

  await waitFor(() => {
    expect(findFrame('Empty')).not.toBe(empty);
  });

  await loadInOrder(['Empty', 'Menu']);

  expect(findFrame('Full')).toBe(full);
  expect(findFrame('Broken')).toBe(broken);
});
