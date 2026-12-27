import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { ALICE, openRoom, sendToBoard, server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { renderBoard, SCREEN } from '#test/render/render-board.tsx';
import { TEAMMATE, toTeammatePlace } from '#test/render/teammate.ts';

import { room } from './room.ts';

const ACCOUNT = {
  email: 'alice@example.com',
  expiresAt: '2026-12-28T10:05:00.000Z',
  name: ALICE.name,
};

async function joinInOrder([name, ...others]: readonly string[]): Promise<void> {
  if (name !== undefined) {
    const participant = { ...TEAMMATE, id: name, name, personId: name };

    await sendToBoard({
      participant: { ...participant, place: toTeammatePlace({}) },
      type: 'joined',
    });

    await joinInOrder(others);
  }
}

async function leave(name: string): Promise<void> {
  await sendToBoard({ id: name, type: 'left' });
}

async function openMorePeople(): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /more people$/u }));
  await screen.findByRole('menu');
}

function findRow(name: string): HTMLElement {
  return screen.getByRole('menuitemradio', { name });
}

async function listFaceNames(): Promise<readonly (string | null)[]> {
  const people = await screen.findByRole('list', { name: 'People on this board' });

  return within(people)
    .getAllByRole('button')
    .map((face) => face.getAttribute('aria-label'));
}

async function waitForFollow(name: string): Promise<void> {
  await waitFor(() => {
    expect(screen.getByText(`Following ${name}`)).toBeTruthy();
  });
}

beforeEach(async () => {
  server.use(http.get('/api/account', () => HttpResponse.json(ACCOUNT)));
  await openRoom();
  renderBoard();
});

afterEach(() => {
  room.stopFollow();
});

it('shows a person their own email address in the menu of their face', async () => {
  await user.click(await screen.findByRole('button', { name: `${ALICE.name}, you` }));

  expect(await screen.findByText(ACCOUNT.email)).toBeTruthy();
});

it('shows three others by name, a count of the rest, and this person last', async () => {
  await joinInOrder(['Eve', 'Carol', 'Dan', 'Bob', 'Frank']);

  expect(await listFaceNames()).toStrictEqual([
    'Follow Bob',
    'Follow Carol',
    'Follow Dan',
    '2 more people',
    `${ALICE.name}, you`,
  ]);

  expect(screen.getByRole('button', { name: '2 more people' }).textContent).toBe('+2');
});

it('shows each face while there is room', async () => {
  await joinInOrder(['Dan', 'Carol', 'Bob']);

  expect(await listFaceNames()).toStrictEqual([
    'Follow Bob',
    'Follow Carol',
    'Follow Dan',
    `${ALICE.name}, you`,
  ]);
});

it('follows a person on a press on the face', async () => {
  await joinInOrder(['Bob']);
  await user.click(await screen.findByRole('button', { name: 'Follow Bob' }));

  await waitForFollow('Bob');
});

it('follows a person of the rest on a press on the name', async () => {
  await joinInOrder(['Bob', 'Carol', 'Dan', 'Eve', 'Frank']);
  await openMorePeople();

  await user.click(findRow(`Frank ${SCREEN}`));

  await waitForFollow('Frank');
});

it('marks the followed person in the open menu', async () => {
  await joinInOrder(['Bob', 'Carol', 'Dan', 'Eve', 'Frank']);
  await openMorePeople();

  act(() => {
    room.follow('Frank');
  });

  expect(findRow(`Frank ${SCREEN}`).getAttribute('aria-checked')).toBe('true');
  expect(findRow(`Eve ${SCREEN}`).getAttribute('aria-checked')).toBe('false');
});

it('keeps the rows of the open menu at their place while people come and go', async () => {
  await joinInOrder(['Bob', 'Carol', 'Dan', 'Eve', 'Frank']);
  await openMorePeople();
  await joinInOrder(['Aaron']);
  await leave('Eve');

  expect(screen.getAllByRole('menuitemradio')).toStrictEqual([
    findRow('Eve Left the board'),
    findRow(`Frank ${SCREEN}`),
  ]);

  await leave('Aaron');
  await leave('Bob');
  await leave('Carol');

  await user.click(findRow(`Frank ${SCREEN}`));
  await waitForFollow('Frank');
});
