import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { openRoom, sendToBoard } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { loadPages, openBoard, renderBoard } from '#test/render/render-board.tsx';
import { TEAMMATE, toTeammateMessage } from '#test/render/teammate.ts';

import { room } from './room.ts';

function readLanguage(): string | null {
  return screen.getByRole('combobox', { name: 'Screen language' }).textContent;
}

function isPressed(name: string): boolean {
  return screen.getByRole('button', { name }).getAttribute('aria-pressed') === 'true';
}

afterEach(() => {
  room.stopFollow();
});

it('gives a person their own view back at the end of a follow', async () => {
  await openRoom();
  renderBoard();
  await loadPages();

  await sendToBoard(
    toTeammateMessage({ view: { locale: 'de', theme: 'dark', viewport: 'desktop' } }),
  );

  act(() => {
    room.follow(TEAMMATE.id);
  });

  await waitFor(() => {
    expect(isPressed('Dark')).toBe(true);
  });

  expect(readLanguage()).toBe('DE');

  act(() => {
    room.stopFollow();
  });

  await waitFor(() => {
    expect(isPressed('Light')).toBe(true);
  });

  expect(readLanguage()).toBe('TR');
});

describe('The follow ends', () => {
  it('with a press on the board', async () => {
    await openBoard();
    await sendToBoard(toTeammateMessage({}));

    act(() => {
      room.follow(TEAMMATE.id);
    });

    await user.click(screen.getByRole('heading', { level: 1 }));

    expect(room.state.followedId).toBeNull();
  });

  it('with a movement in a page', async () => {
    const { full } = await openBoard();

    await sendToBoard(toTeammateMessage({}));

    act(() => {
      room.follow(TEAMMATE.id);
      full.frame.focus();
    });

    await full.send({ type: 'input' });

    expect(room.state.followedId).toBeNull();
  });
});
