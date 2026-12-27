import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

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
import { EDGE, moveEdge, releaseEdge } from './sidebar-edge.ts';

const DRAGGED_BY_PX = 60;
const DRAGGED_WIDTH_PX = SIDEBAR_WIDTH_PX + DRAGGED_BY_PX;

const TOGGLE = page.getByRole('button', { name: 'Show or hide the sidebar' });

it('puts the panel at its new place in one step under reduced motion', async () => {
  await renderBoard(WIDE_WINDOW_PX);

  const { canvasWidths, panelStarts } = recordLayout();

  await TOGGLE.click();
  await expect.poll(() => canvasWidths.at(-1)).toBe(CANVAS_WIDTH_WITHOUT_SIDEBAR_PX);
  await expect.poll(() => panelStarts.at(-1)).toBe(WINDOW_MARGIN_PX);

  expect(panelStarts).toStrictEqual([SIDEBAR_WIDTH_PX, WINDOW_MARGIN_PX]);
});

it('ends a drag and keeps its width when the sidebar closes under the pointer', async () => {
  const board = await renderBoard(WIDE_WINDOW_PX);
  const { canvasWidths } = recordLayout();

  await moveEdge(DRAGGED_BY_PX);
  await expect.poll(measurePanelStart).toBe(DRAGGED_WIDTH_PX);

  await userEvent.keyboard('{Meta>}b{/Meta}');
  await expect.poll(measurePanelStart).toBe(WINDOW_MARGIN_PX);

  await releaseEdge();
  await TOGGLE.click();
  await expect.poll(() => canvasWidths.at(-1)).toBe(CANVAS_WIDTH_PX - DRAGGED_BY_PX);

  await board.unmount();
  await renderBoard(WIDE_WINDOW_PX);

  await expect.element(EDGE).toHaveAttribute('aria-valuenow', String(DRAGGED_WIDTH_PX));
});
