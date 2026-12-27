import { expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { finishMotion, holdMotion } from './hold-motion.ts';
import {
  CANVAS_WIDTH_PX,
  CANVAS_WIDTH_WITHOUT_SIDEBAR_PX,
  measurePanelStart,
  recordLayout,
  SIDEBAR_WIDTH_PX,
  WIDE_WINDOW_PX,
  WINDOW_MARGIN_PX,
} from './record-layout.ts';
import { renderBoard } from './render-board.tsx';
import { EDGE, moveEdge, pressKeyOnEdge, releaseEdge, WIDEST_SIDEBAR_PX } from './sidebar-edge.ts';

const DRAGGED_BY_PX = 60;
const DRAGGED_WIDTH_PX = SIDEBAR_WIDTH_PX + DRAGGED_BY_PX;
const PAST_THE_WIDEST_PX = 600;

// Chromium keeps about 5 million characters for a site.
const LARGEST_TEXT = 4_194_304;

const HALF_CLOSED_PX = (SIDEBAR_WIDTH_PX + WINDOW_MARGIN_PX) / 2;
const HALF_WIDENED_PX = (SIDEBAR_WIDTH_PX + WIDEST_SIDEBAR_PX) / 2;

const TOGGLE = page.getByRole('button', { name: 'Show or hide the sidebar' });

function measureSidebarEnd(): number {
  return page.getByRole('navigation', { name: 'Screens' }).element().getBoundingClientRect().right;
}

function fillStorage(): void {
  for (let length = LARGEST_TEXT; length > 0; length = Math.floor(length / 2)) {
    try {
      localStorage.setItem(`filler-${length}`, 'x'.repeat(length));
    } catch {
      // The next text is smaller, until the last free byte is taken.
    }
  }
}

it('moves the edge of the sidebar with the pointer, and keeps the width after a reload', async () => {
  const board = await renderBoard(WIDE_WINDOW_PX);
  const { canvasWidths } = recordLayout();
  const sidebarPadding = measurePanelStart() - measureSidebarEnd();

  // An edge that slides behind the pointer would stop halfway.
  holdMotion();

  await moveEdge(DRAGGED_BY_PX);
  await expect.poll(measurePanelStart).toBe(DRAGGED_WIDTH_PX);

  expect(measureSidebarEnd() + sidebarPadding).toBe(DRAGGED_WIDTH_PX);

  // The pages on the canvas get no new size on the way.
  await expect
    .poll(() => canvasWidths)
    .toStrictEqual([CANVAS_WIDTH_PX, CANVAS_WIDTH_WITHOUT_SIDEBAR_PX]);

  await releaseEdge();
  await expect.poll(() => canvasWidths.at(-1)).toBe(CANVAS_WIDTH_PX - DRAGGED_BY_PX);

  expect(measurePanelStart()).toBe(DRAGGED_WIDTH_PX);

  await board.unmount();
  await renderBoard(WIDE_WINDOW_PX);

  await expect.element(EDGE).toHaveAttribute('aria-valuenow', String(DRAGGED_WIDTH_PX));
});

it('stops the edge at the widest sidebar, also when the pointer goes on', async () => {
  await renderBoard(WIDE_WINDOW_PX);

  await moveEdge(PAST_THE_WIDEST_PX);
  await releaseEdge();

  await expect.element(EDGE).toHaveAttribute('aria-valuenow', String(WIDEST_SIDEBAR_PX));
});

it('slides the panel with one new size of the canvas, also when the sidebar turns back', async () => {
  await renderBoard(WIDE_WINDOW_PX);
  holdMotion();

  const { canvasWidths, panelStarts } = recordLayout();

  await TOGGLE.click();
  await expect.poll(measurePanelStart).toBe(HALF_CLOSED_PX);

  await TOGGLE.click();
  await expect.element(EDGE).toBeInTheDocument();
  await expect.poll(measurePanelStart).toBe((HALF_CLOSED_PX + SIDEBAR_WIDTH_PX) / 2);

  expect(canvasWidths).toStrictEqual([CANVAS_WIDTH_PX, CANVAS_WIDTH_WITHOUT_SIDEBAR_PX]);

  finishMotion();
  await expect.poll(() => canvasWidths.at(-1)).toBe(CANVAS_WIDTH_PX);

  expect(Math.min(...panelStarts)).toBe(HALF_CLOSED_PX);

  expect(canvasWidths).toStrictEqual([
    CANVAS_WIDTH_PX,
    CANVAS_WIDTH_WITHOUT_SIDEBAR_PX,
    CANVAS_WIDTH_PX,
  ]);
});

it('moves the panel and the sidebar as one after a key, with one new size of the canvas', async () => {
  await renderBoard(WIDE_WINDOW_PX);
  holdMotion();

  const { canvasWidths } = recordLayout();
  const sidebarPadding = measurePanelStart() - measureSidebarEnd();

  await pressKeyOnEdge('{End}');
  await expect.poll(measurePanelStart).toBe(HALF_WIDENED_PX);

  const edge = EDGE.element().getBoundingClientRect();

  expect(measureSidebarEnd() + sidebarPadding).toBe(HALF_WIDENED_PX);
  expect((edge.left + edge.right) / 2).toBe(HALF_WIDENED_PX);
  expect(canvasWidths).toStrictEqual([CANVAS_WIDTH_PX, CANVAS_WIDTH_WITHOUT_SIDEBAR_PX]);

  finishMotion();

  await expect
    .poll(() => canvasWidths.at(-1))
    .toBe(CANVAS_WIDTH_PX + SIDEBAR_WIDTH_PX - WIDEST_SIDEBAR_PX);
});

it('gives the page nothing to scroll to the side while the panel moves', async () => {
  await renderBoard(WIDE_WINDOW_PX);
  await moveEdge(DRAGGED_BY_PX);
  await expect.poll(measurePanelStart).toBe(DRAGGED_WIDTH_PX);

  document.documentElement.scrollLeft = DRAGGED_BY_PX;

  expect(document.documentElement.scrollLeft).toBe(0);

  await releaseEdge();
});

it('changes the width and the view while the storage takes nothing more', async () => {
  await renderBoard(WIDE_WINDOW_PX);
  fillStorage();

  await pressKeyOnEdge('{End}');
  await page.getByRole('button', { name: 'Dark' }).click();

  await expect.poll(measurePanelStart).toBe(WIDEST_SIDEBAR_PX);

  await expect
    .element(page.getByRole('button', { name: 'Dark' }))
    .toHaveAttribute('aria-pressed', 'true');
});
