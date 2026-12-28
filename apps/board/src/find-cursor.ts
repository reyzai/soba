import type { Point } from '@soba/bridge';

import type { PageMessageEvent } from './page-messages.ts';
import type { LiveCursor } from './room-state.ts';

import { findOpenPage } from './open-page.ts';

export interface CursorScope {
  readonly canvas: string;
  readonly fullViewCard: string | null;
  // The name of the size.
  readonly viewport: string;
}

// The nearest point in the box. So a pointer in the sidebar, in the header or beside the window is at the edge.
export function findNearestPoint({ x, y }: Point, box: DOMRect): Point {
  const { bottom, left, right, top } = box;

  return { x: Math.min(Math.max(x, left), right), y: Math.min(Math.max(y, top), bottom) };
}

// Where the pointer is on the page that fills the window.
export function findFullViewCursor(
  pointer: Point,
  { canvas, fullViewCard, viewport }: CursorScope,
): LiveCursor | null {
  const box = findOpenPage()?.querySelector('iframe')?.getBoundingClientRect();

  if (!box || fullViewCard === null || box.width === 0 || box.height === 0) {
    return null;
  }

  const { height, left, top, width } = box;
  const { x, y } = findNearestPoint(pointer, box);

  return {
    canvas,
    page: { card: fullViewCard, height, width },
    viewport,
    x: x - left,
    y: y - top,
  };
}

// Null for a pointer that left the page.
export function findPageCursor(
  { frame, message }: PageMessageEvent,
  { canvas, viewport }: CursorScope,
): LiveCursor | null {
  const card = frame.closest<HTMLElement>('[data-card-name]')?.dataset['cardName'] ?? '';

  if (message.type !== 'pointer' || message.at === null || card === '') {
    return null;
  }

  const { page, point } = message.at;

  return { ...point, canvas, page: { ...page, card }, viewport };
}
