import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { user } from '#test/render/commands.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { toComment, toThread } from '#test/render/threads.ts';
import { changeWindowWidth } from '#test/render/window-settings.ts';

const FIRST_WINDOW_WIDTH = globalThis.innerWidth;

// The smallest window of the Mac app, and one with some room for the sidebar beside the list.
const SMALLEST_WINDOW_WIDTH = 820;
const MIDDLE_WINDOW_WIDTH = 1000;
const WIDE_WINDOW_WIDTH = 1360;

async function pressCommentToggle(): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /^Comments/u }));
}

// The edge goes with the sidebar.
function readSidebarWidth(): string | null {
  return (
    screen
      .queryByRole('separator', { name: 'Width of the sidebar' })
      ?.getAttribute('aria-valuenow') ?? null
  );
}

async function waitForSidebarWidth(width: string | null): Promise<void> {
  await waitFor(() => {
    expect(readSidebarWidth()).toBe(width);
  });
}

afterEach(() => {
  localStorage.clear();
  changeWindowWidth(FIRST_WINDOW_WIDTH);
});

it('shows only the comments with the picked status', async () => {
  await openBoard([
    toThread({ comments: [toComment({ id: 1, text: 'Too dark' })], id: 1 }),
    { ...toThread({ id: 2 }), status: 'resolved' },
  ]);

  await user.click(screen.getByRole('button', { name: /^Comments/u }));

  const list = within(await screen.findByRole('complementary', { name: 'Comments' }));

  expect(list.getByRole('button', { name: /Too dark/u })).toBeTruthy();
  expect(list.getByRole('button', { name: /Wrong colour/u })).toBeTruthy();

  await user.click(list.getByRole('combobox', { name: 'Show' }));
  await user.click(await screen.findByRole('option', { name: 'Resolved' }));

  expect(await list.findByRole('button', { name: /Wrong colour/u })).toBeTruthy();
  expect(list.queryByRole('button', { name: /Too dark/u })).toBeNull();
});

describe('The list and the sidebar in a narrow window', () => {
  it('stand there one at a time, so the canvas keeps its room', async () => {
    changeWindowWidth(SMALLEST_WINDOW_WIDTH);
    await openBoard();
    await waitForSidebarWidth('272');

    await pressCommentToggle();
    await screen.findByRole('complementary', { name: 'Comments' });
    await waitForSidebarWidth(null);

    await user.click(screen.getByRole('button', { name: 'Show or hide the sidebar' }));
    await waitForSidebarWidth('272');

    expect(screen.queryByRole('complementary', { name: 'Comments' })).toBeNull();
  });

  it('bring the sidebar back when the list closes', async () => {
    changeWindowWidth(SMALLEST_WINDOW_WIDTH);
    await openBoard();
    await pressCommentToggle();
    await waitForSidebarWidth(null);
    await user.click(screen.getByRole('button', { name: 'Close comments' }));

    await waitForSidebarWidth('272');
  });

  it('stand side by side as soon as the window has room for both', async () => {
    changeWindowWidth(MIDDLE_WINDOW_WIDTH);
    await openBoard();
    await pressCommentToggle();
    await waitForSidebarWidth('260');

    screen.getByRole('separator', { name: 'Width of the sidebar' }).focus();
    await user.keyboard('{Home}{End}');
    await waitForSidebarWidth('260');

    changeWindowWidth(WIDE_WINDOW_WIDTH);
    await waitForSidebarWidth('260');
  });

  it('leave the sidebar the width that the person chose', async () => {
    changeWindowWidth(MIDDLE_WINDOW_WIDTH);
    await openBoard();
    await pressCommentToggle();
    await waitForSidebarWidth('260');
    changeWindowWidth(WIDE_WINDOW_WIDTH);

    await waitForSidebarWidth('272');
  });
});
