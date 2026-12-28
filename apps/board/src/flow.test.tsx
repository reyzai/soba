import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { openRoom, readSentPlace, sendToBoard } from '#test/render/board-server.ts';
import {
  allowBrowserScreen,
  readFullViewCard,
  setBrowserScreen,
} from '#test/render/browser-screen.ts';
import { user } from '#test/render/commands.ts';
import {
  loadInOrder,
  loadPages,
  renderBoard,
  SCREEN,
  toScreen,
  toStateId,
} from '#test/render/render-board.tsx';
import { TEAMMATE, toOlderPlace, toTeammateMessage } from '#test/render/teammate.ts';
import { toThread } from '#test/render/threads.ts';

import { readParticipantPlace } from './participant-place.ts';
import { readJson } from './read-json.ts';
import { room } from './room.ts';

const OTHER_SCREEN = { ...toScreen(0), path: ['Settings', 'Profile'] };

// The order of the steps is not the order of the stories.
const FLOW = {
  name: 'Member invite',
  steps: [
    { action: 'Invite', from: toStateId('Empty'), to: toStateId('Full') },
    { action: 'Wrong address', from: toStateId('Empty'), to: toStateId('Invalid') },
  ],
};

// What such a page needs of a place.
const OLDER_PLACE = z.object({ area: z.object({ height: z.number(), width: z.number() }) });

const STATES = ['Full', 'Invalid', 'Empty', 'Loading'].map((name) => ({ hasPresses: false, name }));

const FULL = `${SCREEN} / Full`;
const EMPTY = `${SCREEN} / Empty`;
const INVALID = `${SCREEN} / Invalid`;

function readCards(): readonly (string | undefined)[] {
  return [...document.querySelectorAll<HTMLElement>('[data-card-name]')].map(
    ({ dataset }) => dataset['cardName'],
  );
}

async function findHeading(name: string): Promise<HTMLElement> {
  return screen.findByRole('heading', { level: 1, name });
}

async function waitForFullView(name: string): Promise<void> {
  await waitFor(() => {
    expect(readFullViewCard()).toBe(name);
  });
}

async function pressComment(state: string): Promise<void> {
  location.hash = '#flow=Member+invite';
  await openRoom([toThread({ id: 90, state })]);
  renderBoard({ flows: [FLOW], states: STATES });
  await findHeading(FLOW.name);
  await user.click(screen.getByRole('button', { name: /^Comments/u }));

  const list = within(await screen.findByRole('complementary', { name: 'Comments' }));

  await user.click(list.getByRole('button', { name: /Wrong colour/u }));
}

beforeEach(() => {
  allowBrowserScreen();
});

afterEach(() => {
  setBrowserScreen(null);
  room.stopFollow();
});

describe('A flow', () => {
  it('opens from the sidebar with the states of its steps', async () => {
    renderBoard({ flows: [FLOW], states: STATES });

    const sidebar = within(await screen.findByRole('navigation', { name: 'Screens' }));

    await user.click(sidebar.getByRole('link', { name: FLOW.name }));
    await findHeading(FLOW.name);

    expect(readCards()).toStrictEqual([EMPTY, FULL, INVALID]);

    expect(sidebar.getByRole('link', { name: FLOW.name }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('opens from a link', async () => {
    location.hash = '#flow=Member+invite';
    renderBoard({ flows: [FLOW], states: STATES });

    expect(await findHeading(FLOW.name)).toBeTruthy();
    expect(readCards()).toStrictEqual([EMPTY, FULL, INVALID]);
  });

  it('gives way to the screen of the link when the flow is gone', async () => {
    location.hash = '#flow=Old+name&screen=Settings+%2F+Profile';
    renderBoard({ flows: [FLOW], screens: [toScreen(0), OTHER_SCREEN] });

    expect(await findHeading('Profile')).toBeTruthy();
  });

  it('shows its states in the order of its steps in a presentation', async () => {
    location.hash = '#flow=Member+invite';
    renderBoard({ flows: [FLOW], states: STATES });
    await loadInOrder([EMPTY, FULL, INVALID]);
    await user.click(screen.getByRole('button', { name: 'Present all states' }));
    await waitForFullView(EMPTY);
    await user.keyboard('{ArrowRight}');
    await waitForFullView(FULL);
    await user.keyboard('{ArrowRight}');
    await waitForFullView(INVALID);
  });

  it('names the page of each state, also where the card has no room for it', async () => {
    location.hash = '#flow=Member+invite';
    renderBoard({ flows: [FLOW], states: STATES });

    const name = await screen.findByRole('heading', { level: 2, name: 'Full' });

    expect(name.title).toBe(FULL);
  });

  it('names a state that no story has, and shows the others', async () => {
    location.hash = '#flow=Member+invite';
    renderBoard({ flows: [FLOW], states: STATES.filter(({ name }) => name !== 'Invalid') });

    expect(await screen.findByText('This state does not exist')).toBeTruthy();

    expect(
      screen.getByText(`The flow names ${toStateId('Invalid')}, and no story has this ID.`),
    ).toBeTruthy();

    expect(readCards()).toStrictEqual([EMPTY, FULL]);
  });
});

it('opens the state of a link whose flow is gone', async () => {
  location.hash = '#flow=Old+name&screen=Settings+%2F+Members&state=Empty';
  renderBoard({ flows: [FLOW] });
  await loadPages();
  await user.keyboard('f');
  await waitForFullView('Empty');
});

describe('A press on a comment in the list', () => {
  it('stays in the open flow when the state stands there', async () => {
    await pressComment('Full');

    expect(await findHeading(FLOW.name)).toBeTruthy();
    expect(new URLSearchParams(location.hash.slice(1)).get('state')).toBe('Full');
  });

  it('opens the screen of any other state', async () => {
    await pressComment('Loading');

    expect(await findHeading('Members')).toBeTruthy();
  });
});

it('gives a page that is older than the flows no place in a flow', async () => {
  location.hash = '#flow=Member+invite';
  await openRoom();
  renderBoard({ flows: [FLOW] });
  await findHeading(FLOW.name);

  await waitFor(() => {
    expect(readParticipantPlace(readSentPlace())?.flow).toBe(FLOW.name);
  });

  const sentPlace = readJson(z.unknown(), readSentPlace() ?? '');

  expect(OLDER_PLACE.safeParse(sentPlace).success).toBe(false);
});

it('follows a teammate whose page is older than the flows', async () => {
  location.hash = '#flow=Member+invite';
  await openRoom();
  renderBoard({ flows: [FLOW] });
  await findHeading(FLOW.name);

  await sendToBoard(toTeammateMessage({}));
  await sendToBoard({ id: TEAMMATE.id, place: toOlderPlace(), type: 'looked' });

  act(() => {
    room.follow(TEAMMATE.id);
  });

  expect(await findHeading('Members')).toBeTruthy();
});
