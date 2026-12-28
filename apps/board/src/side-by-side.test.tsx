import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { openRoom, readSentPlace, sendToBoard } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import {
  findFrame,
  loadPage,
  loadPages,
  openBoard,
  renderBoard,
  SCREEN,
} from '#test/render/render-board.tsx';
import { TEAMMATE, toTeammateMessage } from '#test/render/teammate.ts';
import { toThread } from '#test/render/threads.ts';

import { readParticipantPlace } from './participant-place.ts';
import { room } from './room.ts';

function listPageNames(): readonly string[] {
  return [...document.querySelectorAll('iframe')].map(({ title }) => title);
}

async function showThemes(state: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: `More for ${state}` }));
  await user.click(await screen.findByRole('menuitem', { name: 'Themes' }));

  await waitFor(() => {
    expect(listPageNames()).toStrictEqual(['Light', 'Dark']);
  });
}

afterEach(() => {
  room.stopFollow();
});

it('shows one state in each theme, and the page with all its states again', async () => {
  await openBoard();
  await showThemes('Full');
  await loadPage('Light');
  await loadPage('Dark');

  expect(findFrame('Light').src).toContain('Full&globals=theme:light;locale:tr');
  expect(findFrame('Dark').src).toContain('Full&globals=theme:dark;locale:tr');

  await user.click(screen.getByRole('link', { name: 'Members' }));

  await waitFor(() => {
    expect(listPageNames()).toStrictEqual(['Full', 'Empty']);
  });
});

async function pressBackButton(): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Back to all states' }));
}

async function pressEscape(): Promise<void> {
  await user.keyboard('{Escape}');
}

it.each([
  { goBack: pressBackButton, way: 'button' },
  { goBack: pressEscape, way: 'Escape key' },
])('goes back to the states of the page with the $way', async ({ goBack }) => {
  await openBoard();
  await showThemes('Full');
  await goBack();

  await waitFor(() => {
    expect(listPageNames()).toStrictEqual(['Full', 'Empty']);
  });

  expect(screen.queryByRole('button', { name: 'Back to all states' })).toBeNull();
});

it('closes an open menu before it leaves side by side', async () => {
  await openBoard();
  await showThemes('Full');
  await user.click(screen.getByRole('button', { name: 'More for Light' }));
  await screen.findByRole('menuitem', { name: 'Themes' });
  await user.keyboard('{Escape}');

  await waitFor(() => {
    expect(screen.queryByRole('menuitem', { name: 'Themes' })).toBeNull();
  });

  expect(listPageNames()).toStrictEqual(['Light', 'Dark']);
});

it('keeps the keyboard on the canvas when the card of the menu makes way', async () => {
  await openBoard();
  await showThemes('Full');

  await waitFor(() => {
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });
});

it('shows a comment only on the page that has the theme of the comment', async () => {
  const view = { locale: 'tr', theme: 'dark', viewport: 'desktop' };

  await openBoard([toThread({ id: 61, view })]);
  await showThemes('Full');

  const pin = await screen.findByRole('button', { name: /^Comment by .*Wrong colour/u });

  expect(pin.closest('article')?.dataset['cardName']).toBe('Dark');
});

it('tells the others the page that shows when the address names a missing state', async () => {
  await openRoom();

  location.hash = new URLSearchParams({
    screen: SCREEN,
    'side-by-side': 'theme',
    state: 'Gone',
  }).toString();

  renderBoard();
  await loadPages();

  await waitFor(() => {
    expect(readParticipantPlace(readSentPlace())).toMatchObject({
      screen: SCREEN,
      sideBySide: null,
      state: null,
    });
  });
});

it('gives each page a name of its own for a comment', async () => {
  await openBoard();
  await showThemes('Full');
  await user.keyboard('c');

  expect(await screen.findByRole('button', { name: 'Comment on Full, Light' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Comment on Full, Dark' })).toBeTruthy();
});

it('goes side by side with the person whom this one follows', async () => {
  await openRoom();
  renderBoard();
  await loadPages();
  await sendToBoard(toTeammateMessage({ sideBySide: 'locale', state: 'Empty' }));

  act(() => {
    room.follow(TEAMMATE.id);
  });

  await waitFor(() => {
    expect(listPageNames()).toStrictEqual(['TR', 'EN', 'DE']);
  });
});
