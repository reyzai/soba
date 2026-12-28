import type { RenderResult } from 'vitest-browser-react';

import { expect, it } from 'vitest';
import { page } from 'vitest/browser';

import type { OpenProject } from '#src/open-project.ts';

import {
  measurePanelStart,
  SIDEBAR_WIDTH_PX,
  WIDE_WINDOW_PX,
  WINDOW_MARGIN_PX,
} from './record-layout.ts';
import { renderBoard, WINDOW_HEIGHT } from './render-board.tsx';
import { EDGE, moveEdge, pressKeyOnEdge, releaseEdge, WIDEST_SIDEBAR_PX } from './sidebar-edge.ts';

// The narrowest window with a sidebar beside the panel.
const NARROW_WINDOW_PX = 768;

// The name and the controls stand on one line here, until a drag takes the room between them.
const MIDDLE_WINDOW_PX = 1100;
const DRAGGED_BY_PX = 140;

const FIRST_ONE_LINE_PANEL_PX = 768;

const LONG_NAMES: OpenProject = {
  project: {
    hasNamesake: false,
    id: 'storefront',
    name: 'The storefront of the winter collection',
    symbol: null,
  },
  serverName: 'design-systems.northern-region.example.com',
};

const FIRST_ONE_LINE_WINDOW_PX = FIRST_ONE_LINE_PANEL_PX + SIDEBAR_WIDTH_PX + WINDOW_MARGIN_PX;

function measureMiddle(element: Element): number {
  const { bottom, top } = element.getBoundingClientRect();

  return (top + bottom) / 2;
}

function measureControls(screen: RenderResult): DOMRect {
  return screen.getByRole('group', { name: 'View' }).element().getBoundingClientRect();
}

function isNameClearOfControls(screen: RenderResult): boolean {
  const controls = measureControls(screen);
  const name = screen.getByRole('heading', { level: 1 }).element().getBoundingClientRect();

  if (name.left < measurePanelStart()) {
    return false;
  }

  return name.right <= controls.left || name.bottom <= controls.top;
}

it('keeps the name of the page clear of the controls beside the widest sidebar', async () => {
  const wideScreen = await renderBoard(WIDE_WINDOW_PX);
  const lastControl = wideScreen.getByRole('button', { name: 'Comments' }).element();
  const { right: headerEnd } = lastControl.getBoundingClientRect();

  await wideScreen.unmount();

  const screen = await renderBoard(NARROW_WINDOW_PX);

  await pressKeyOnEdge('{End}');
  await expect.element(EDGE).toHaveAttribute('aria-valuenow', String(WIDEST_SIDEBAR_PX));
  await expect.poll(measurePanelStart).toBe(WIDEST_SIDEBAR_PX);

  expect(isNameClearOfControls(screen)).toBe(true);

  expect(NARROW_WINDOW_PX - measureControls(screen).right).toBe(WIDE_WINDOW_PX - headerEnd);
});

it('keeps the name and the controls on one line while the panel has room for them', async () => {
  const screen = await renderBoard(FIRST_ONE_LINE_WINDOW_PX);
  const middle = measureMiddle(screen.getByRole('heading', { level: 1 }).element());

  expect(measureMiddle(screen.getByRole('group', { name: 'View' }).element())).toBeCloseTo(middle);

  await page.viewport(FIRST_ONE_LINE_WINDOW_PX - 1, WINDOW_HEIGHT);

  await expect
    .poll(() => measureControls(screen).top)
    .toBeGreaterThan(
      screen.getByRole('heading', { level: 1 }).element().getBoundingClientRect().bottom,
    );

  expect(isNameClearOfControls(screen)).toBe(true);
});

it('keeps the name of the page clear of the controls during a drag', async () => {
  const screen = await renderBoard(MIDDLE_WINDOW_PX);

  await moveEdge(DRAGGED_BY_PX);
  await expect.poll(measurePanelStart).toBe(SIDEBAR_WIDTH_PX + DRAGGED_BY_PX);

  expect(isNameClearOfControls(screen)).toBe(true);

  await releaseEdge();
});

it('cuts the long names of a project and its server in the sidebar', async () => {
  const screen = await renderBoard(NARROW_WINDOW_PX, { openProject: LONG_NAMES });
  const label = screen.getByTitle(/on design-systems/u);

  await expect.element(label).toBeVisible();

  const { right } = label.element().getBoundingClientRect();

  expect(right).toBeLessThan(measurePanelStart());
  expect(label.element().scrollWidth).toBe(label.element().clientWidth);
});

it.for([NARROW_WINDOW_PX, MIDDLE_WINDOW_PX, WIDE_WINDOW_PX])(
  'keeps the long names of a project and its server clear of the controls at %i px',
  async (width) => {
    const screen = await renderBoard(width, { openProject: LONG_NAMES });

    await screen.getByRole('button', { name: 'Show or hide the sidebar' }).click();
    await expect.poll(measurePanelStart).toBe(WINDOW_MARGIN_PX);

    const path = screen.getByRole('navigation', { name: 'Breadcrumb' });

    await expect.element(path.getByTitle(/on design-systems/u)).toBeVisible();

    expect(isNameClearOfControls(screen)).toBe(true);
  },
);
