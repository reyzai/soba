import { expect, it } from 'vitest';

import type { LiveCursor } from './room-state.ts';

import { toCanvasPoint, toFullViewPoint } from './cursor-points.ts';

// The page of one state on the canvas.
const PAGE_RECT = { height: 1000, width: 1440, x: 100, y: 200 };

const ON_CANVAS: LiveCursor = {
  canvas: 'Settings / Members',
  page: null,
  viewport: 'desktop',
  x: 820,
  y: 700,
};

// The middle of a window with half the size, so the whole page is smaller there.
const IN_FULL_VIEW: LiveCursor = {
  ...ON_CANVAS,
  page: { card: 'Default', height: 500, width: 720 },
  x: 360,
  y: 250,
};

it('shows a point of the canvas where it is', () => {
  expect(toCanvasPoint(ON_CANVAS, () => undefined)).toStrictEqual({ x: 820, y: 700 });
});

it('shows the middle of a page in the full view at the middle of its card', () => {
  expect(toCanvasPoint(IN_FULL_VIEW, () => PAGE_RECT)).toStrictEqual({ x: 820, y: 700 });
});

it('shows a point at its place in the layout when only one of two equally wide pages has its full height', () => {
  const inWindow = {
    ...ON_CANVAS,
    page: { card: 'Default', height: 500, width: 1440 },
    x: 720,
    y: 250,
  };

  expect(toCanvasPoint(inWindow, () => PAGE_RECT)).toStrictEqual({ x: 820, y: 450 });
});

it('shows the middle of the card at the middle of the page in the full view', () => {
  const size = { height: 500, width: 720 };

  expect(toFullViewPoint(ON_CANVAS, PAGE_RECT, size)).toStrictEqual({ x: 360, y: 250 });
});

it('shows a person in the full view at the same point on a window of another size', () => {
  const size = { height: 900, width: 720 };

  expect(toFullViewPoint(IN_FULL_VIEW, PAGE_RECT, size)).toStrictEqual({ x: 360, y: 450 });
});

it('shows no point beside the card on the page in the full view', () => {
  const beside = { ...ON_CANVAS, x: 20 };

  expect(toFullViewPoint(beside, PAGE_RECT, { height: 500, width: 720 })).toBeUndefined();
});
