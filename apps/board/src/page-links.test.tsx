import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { StoryPage } from '#test/render/story-page.ts';

import { openRoom } from '#test/render/board-server.ts';
import { readFullViewCard, setBrowserScreen } from '#test/render/browser-screen.ts';
import { user } from '#test/render/commands.ts';
import {
  findFrame,
  loadPage,
  loadPages,
  openBoard,
  renderBoard,
  toScreen,
} from '#test/render/render-board.tsx';

import { readPlace } from './place.ts';

const TEAMS = {
  ...toScreen(0, [{ hasPresses: false, name: 'One team' }]),
  path: ['Settings', 'Teams'],
};

async function press(page: StoryPage, path: string): Promise<void> {
  act(() => {
    page.frame.focus();
  });

  await page.send({ path, type: 'link' });
}

async function openBoardWithTeams(): Promise<StoryPage> {
  await openRoom([]);
  renderBoard({ screens: [toScreen(0), TEAMS] });

  const { full } = await loadPages();

  return full;
}

async function openFullView(): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Show Full in full view' }));

  await waitFor(() => {
    expect(readFullViewCard()).toBe('Full');
  });
}

afterEach(() => {
  setBrowserScreen(null);
});

describe('A link in a page', () => {
  it('goes to the state that the settings name for its path', async () => {
    const { full } = await openBoard();

    await press(full, '/invites?from=mail');

    expect(readPlace()).toMatchObject({ screen: 'Settings / Members', state: 'Empty' });
  });

  it('goes to the first state of another page', async () => {
    const full = await openBoardWithTeams();

    await press(full, '/teams/42/');

    expect(readPlace()).toMatchObject({ screen: 'Settings / Teams', state: 'One team' });
  });

  it('says that the board does not have its page', async () => {
    const { full } = await openBoard();
    const before = location.hash;

    await press(full, '/billing');

    expect(await screen.findByText(/No page of the board stands for \/billing\./u)).toBeTruthy();
    expect(location.hash).toBe(before);
  });

  it('does nothing without the person', async () => {
    const { full } = await openBoard();
    const before = location.hash;

    await full.send({ path: '/invites', type: 'link' });

    expect(location.hash).toBe(before);
  });
});

describe('A link in the full view', () => {
  it('opens a state of the same page in the full view', async () => {
    const { full } = await openBoard();

    await openFullView();
    await press(full, '/invites');

    await waitFor(() => {
      expect(readFullViewCard()).toBe('Empty');
    });
  });

  it('opens another page in the full view', async () => {
    const full = await openBoardWithTeams();

    await openFullView();
    await press(full, '/teams/42');

    await waitFor(() => {
      expect(readFullViewCard()).toBe('One team');
    });

    expect(readPlace()).toMatchObject({ screen: 'Settings / Teams' });

    await loadPage('One team');

    expect(readFullViewCard()).toBe('One team');
  });
});

it('starts a page again that went to an address without a story', async () => {
  const { full } = await openBoard();

  act(() => {
    full.frame.focus();
  });

  await full.send({ type: 'input' });
  fireEvent.load(full.frame);
  fireEvent.load(full.frame);

  expect(await screen.findByText(/The page went to an address/u)).toBeTruthy();

  await waitFor(() => {
    expect(findFrame('Full')).not.toBe(full.frame);
  });

  await loadPage('Full');
});
