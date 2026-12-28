import type { Locator } from 'vitest/browser';

import { afterEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { closeCommentList } from '#src/open-comment-list.ts';
import { dropNewPin } from '#src/open-comment.ts';

import { renderBoard } from './render-board.tsx';
import { pressKeyOnEdge } from './sidebar-edge.ts';

const CANVAS = page.getByRole('main');
const COMMENTS = page.getByRole('complementary', { name: 'Comments' });
const NEW_COMMENT = page.getByRole('dialog', { name: 'New comment' });
const TOOLBAR = page.getByRole('toolbar', { name: 'Canvas' });

// The smallest window of the Mac app, and one where the list of the comments makes the sidebar smaller.
const SMALLEST_WINDOW_PX = 820;
const MIDDLE_WINDOW_PX = 1000;
const WINDOW_WIDTHS = [SMALLEST_WINDOW_PX, MIDDLE_WINDOW_PX];

function measure(locator: Locator): DOMRect {
  return locator.element().getBoundingClientRect();
}

function isOverCanvas(locator: Locator): boolean {
  const { left, right } = measure(locator);
  const canvas = measure(CANVAS);

  return canvas.left <= left && right <= canvas.right;
}

async function renderWithWidestSidebar(windowWidth: number): Promise<void> {
  await renderBoard(windowWidth, { openBoard: 'branch:main' });
  await pressKeyOnEdge('{End}');
}

afterEach(() => {
  dropNewPin();
  closeCommentList();
});

it.for(WINDOW_WIDTHS)('keeps the toolbar whole beside the comments at %i px', async (width) => {
  await renderWithWidestSidebar(width);
  await page.getByRole('button', { name: /^Comments/u }).click();
  await expect.element(COMMENTS).toBeVisible();

  // The list slides in from the right edge of the window.
  await expect.poll(() => measure(COMMENTS).right).toBeLessThan(width);
  await expect.poll(() => isOverCanvas(TOOLBAR)).toBe(true);
});

it.for(WINDOW_WIDTHS)(
  'keeps a comment clear of the sidebar and the toolbar at %i px',
  async (width) => {
    await renderWithWidestSidebar(width);
    await userEvent.keyboard('c');
    await page.getByRole('button', { name: 'Comment on Full' }).click();
    await expect.element(NEW_COMMENT).toBeVisible();

    await expect.poll(() => isOverCanvas(NEW_COMMENT)).toBe(true);

    expect(measure(NEW_COMMENT).bottom).toBeLessThanOrEqual(measure(TOOLBAR).top);
  },
);
