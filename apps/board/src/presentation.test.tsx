import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { RenderedBoard } from '#test/render/render-board.tsx';

import { openRoom, sendToBoard } from '#test/render/board-server.ts';
import {
  allowBrowserScreen,
  readFullViewCard,
  setBrowserScreen,
} from '#test/render/browser-screen.ts';
import { readMode, user, waitForFocus } from '#test/render/commands.ts';
import { findFrame, loadInOrder, loadPage, renderBoard } from '#test/render/render-board.tsx';
import { TEAMMATE, toTeammateMessage, toTeammatePlace } from '#test/render/teammate.ts';

import { room } from './room.ts';

const PAGE_LIMIT = 10;

const [ONE = '', TWO = '', THREE = '', ...OTHERS] = Array.from(
  { length: PAGE_LIMIT + 1 },
  (_name, index) => `State ${String(index)}`,
);

function toStates(names: readonly string[]): readonly { hasPresses: boolean; name: string }[] {
  return names.map((name) => ({ hasPresses: false, name }));
}

function openPage(names: readonly string[]): RenderedBoard {
  return renderBoard({ states: toStates(names) });
}

function readAnnouncements(): readonly string[] {
  return screen
    .getAllByRole('status')
    .map(({ textContent }) => textContent)
    .filter((text) => text !== '')
    .toSorted();
}

async function waitForFullView(name: string): Promise<void> {
  await waitFor(() => {
    expect(readFullViewCard()).toBe(name);
  });
}

async function choose(name: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: `More for ${name}` }));
  await user.click(await screen.findByRole('menuitemcheckbox', { name: 'In the presentation' }));
}

beforeEach(() => {
  allowBrowserScreen();
});

afterEach(() => {
  setBrowserScreen(null);
  room.stopFollow();
});

describe('A presentation', () => {
  it('shows the states of the page in order, over the whole screen', async () => {
    openPage([ONE, TWO]);
    await loadInOrder([ONE, TWO]);
    await user.click(screen.getByRole('button', { name: 'Present all states' }));
    await waitForFullView(ONE);

    await user.keyboard('{ArrowRight}');
    await waitForFullView(TWO);

    // The last one stays.
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{ArrowLeft}');
    await waitForFullView(ONE);

    expect(document.fullscreenElement).not.toBeNull();
  });

  it('goes on with the arrow keys after a press in the page', async () => {
    openPage([ONE, TWO, THREE]);

    const first = await loadPage(ONE);

    await loadInOrder([TWO, THREE]);
    await user.click(screen.getByRole('button', { name: 'Present all states' }));
    await waitForFullView(ONE);

    act(() => {
      first.frame.focus();
    });

    await first.send({ action: 'next-state', type: 'action' });
    await waitForFullView(TWO);

    // A field of the page would take the keys.
    expect(document.activeElement).toBe(document.body);
  });

  it('shows only the chosen states', async () => {
    openPage([ONE, TWO, THREE]);
    await loadInOrder([ONE, TWO, THREE]);
    await choose(THREE);
    await choose(ONE);
    await user.click(screen.getByRole('button', { name: 'Present 2 states' }));
    await waitForFullView(ONE);

    await user.keyboard('{ArrowRight}');
    await waitForFullView(THREE);
  });

  it('keeps the state on the screen until the next one is loaded', async () => {
    openPage([ONE, TWO]);
    await loadPage(ONE);
    await user.click(screen.getByRole('button', { name: 'Present all states' }));
    await waitForFullView(ONE);
    await user.keyboard('{ArrowRight}');

    expect(await screen.findAllByText(`Loading ${TWO}`)).not.toHaveLength(0);
    expect(readFullViewCard()).toBe(ONE);

    await loadPage(TWO);
    await waitForFullView(TWO);

    expect(screen.queryAllByText(`Loading ${TWO}`)).toHaveLength(0);
  });

  it('loads the next state early on a full board', async () => {
    const loaded = [ONE, TWO, THREE, ...OTHERS].slice(0, PAGE_LIMIT);
    const [last = ''] = OTHERS.slice(-1);

    openPage([...loaded, last]);
    await loadInOrder(loaded);
    location.hash = new URLSearchParams({ state: loaded.at(-1) ?? '' }).toString();
    await user.keyboard('f');
    await waitForFullView(loaded.at(-1) ?? '');

    await waitFor(() => {
      expect(findFrame(last).src).not.toBe('');
    });
  });
});

describe('A page that has to fill the window, before it is loaded', () => {
  it('stays in its card after Escape', async () => {
    openPage([ONE]);
    await user.click(await screen.findByRole('button', { name: `Show ${ONE} in full view` }));
    await screen.findByText(`Loading ${ONE}`);
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByText(`Loading ${ONE}`)).toBeNull();
    });

    await loadPage(ONE);

    expect(readFullViewCard()).toBeUndefined();
  });

  it('ends the presentation when a new version has no such state', async () => {
    const { publish } = openPage([ONE, TWO]);

    await loadPage(ONE);
    await user.click(screen.getByRole('button', { name: 'Present all states' }));
    await waitForFullView(ONE);
    await user.keyboard('{ArrowRight}');
    await screen.findByText(`Loading ${TWO}`);
    await publish(toStates([ONE]));

    await waitFor(() => {
      expect(readFullViewCard()).toBeUndefined();
    });

    expect(screen.queryByText(`Loading ${TWO}`)).toBeNull();
    expect(document.fullscreenElement).toBeNull();
  });

  it('opens for a follower when the version with its state arrives', async () => {
    await openRoom();

    const { publish } = openPage([ONE]);

    await loadPage(ONE);
    await sendToBoard(toTeammateMessage({ fullScreenCard: TWO }));

    act(() => {
      room.follow(TEAMMATE.id);
    });

    await publish(toStates([ONE, TWO]));
    await loadPage(TWO);
    await waitForFullView(TWO);
  });
});

it('tells a screen reader each state once', async () => {
  openPage([ONE, TWO]);
  await loadPage(ONE);
  await user.click(screen.getByRole('button', { name: 'Present all states' }));
  await waitForFullView(ONE);

  expect(readAnnouncements()).toStrictEqual([`${ONE}, 1 of 2`]);

  await user.keyboard('{ArrowRight}');
  await screen.findByText(`Loading ${TWO}`);

  expect(readAnnouncements()).toStrictEqual([`Loading ${TWO}`, `${ONE}, 1 of 2`]);

  await loadPage(TWO);
  await waitForFullView(TWO);

  expect(readAnnouncements()).toStrictEqual([`${TWO}, 2 of 2`]);
});

it('gives the focus back at the end', async () => {
  openPage([ONE]);
  await loadPage(ONE);

  const present = screen.getByRole('button', { name: 'Present all states' });

  present.focus();
  await user.keyboard('{Enter}');
  await waitForFullView(ONE);
  await user.keyboard('{Escape}');
  await waitForFocus(present);

  expect(readFullViewCard()).toBeUndefined();
});

it('counts only the chosen states that the page still has', async () => {
  const { publish } = openPage([ONE, TWO]);

  await loadInOrder([ONE, TWO]);
  await choose(ONE);
  await choose(TWO);
  await publish(toStates([ONE]));

  expect(await screen.findByRole('button', { name: 'Present 1 state' })).toBeTruthy();
});

it('starts for no story that asks for the next state', async () => {
  openPage([ONE, TWO]);

  const { frame, send } = await loadPage(ONE);

  await loadPage(TWO);

  act(() => {
    frame.focus();
  });

  await send({ action: 'next-state', type: 'action' });
  await user.click(screen.getByRole('button', { name: `Show ${TWO} in full view` }));
  await waitForFullView(TWO);

  act(() => {
    frame.focus();
  });

  await send({ action: 'previous-state', type: 'action' });
  await send({ action: 'leave', type: 'action' });

  expect(readFullViewCard()).toBe(TWO);
});

it('ends with one Escape while the followed person comments', async () => {
  await openRoom();
  openPage([ONE]);
  await loadPage(ONE);
  await sendToBoard(toTeammateMessage({ fullScreenCard: ONE, mode: 'comment' }));

  act(() => {
    room.follow(TEAMMATE.id);
  });

  await waitForFullView(ONE);

  await waitFor(() => {
    expect(readMode()).toBe('comment');
  });

  await user.keyboard('{Escape}');

  await waitFor(() => {
    expect(readFullViewCard()).toBeUndefined();
  });

  expect(readMode()).toBe('hand');
});

it('gives the arrow keys to the mark of a person who comments', async () => {
  await openRoom();
  openPage([ONE, TWO]);
  await loadInOrder([ONE, TWO]);
  await user.keyboard('f');
  await waitForFullView(ONE);
  await user.keyboard('c');
  await screen.findByRole('button', { name: `Comment on ${ONE}` });
  await user.keyboard('{ArrowRight}');
  await user.keyboard('{Escape}');

  expect(readFullViewCard()).toBe(ONE);
});

it('keeps the last state for a follower until the next one is loaded', async () => {
  await openRoom();
  openPage([ONE, TWO]);
  await loadPage(ONE);
  await sendToBoard(toTeammateMessage({ fullScreenCard: ONE }));

  act(() => {
    room.follow(TEAMMATE.id);
  });

  await waitForFullView(ONE);

  await sendToBoard({
    id: TEAMMATE.id,
    place: toTeammatePlace({ fullScreenCard: TWO }),
    type: 'looked',
  });

  expect(readFullViewCard()).toBe(ONE);

  await loadPage(TWO);
  await waitForFullView(TWO);
});
