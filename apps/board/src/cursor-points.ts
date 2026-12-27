import type { Point, Size } from '@soba/bridge';
import type { Rect } from '@xyflow/react';

import { fitPage } from '@soba/bridge';

import type { LiveCursor } from './room-state.ts';

// The same point on a page that shows as a whole in a place of another size.
function movePoint({ x, y }: Point, page: Size, place: Size): Point {
  const fit = fitPage(page, place);

  return { x: fit.x + x * fit.scale, y: fit.y + y * fit.scale };
}

// Undefined for a page that is not on this canvas.
export function toCanvasPoint(
  { page, x, y }: LiveCursor,
  findPageRect: (card: string) => Rect | undefined,
): Point | undefined {
  if (page === null) {
    return { x, y };
  }

  const pageRect = findPageRect(page.card);

  if (pageRect === undefined) {
    return undefined;
  }

  // At the same width the layout is the same, also when only one of the two pages has grown to its content.
  const point = page.width === pageRect.width ? { x, y } : movePoint({ x, y }, page, pageRect);

  return { x: pageRect.x + point.x, y: pageRect.y + point.y };
}

// The point on a page in the full view. Undefined for a point beside the page.
export function toFullViewPoint(
  { page, x, y }: LiveCursor,
  pageRect: Rect,
  size: Size,
): Point | undefined {
  if (page !== null) {
    return movePoint({ x, y }, page, size);
  }

  const point = { x: x - pageRect.x, y: y - pageRect.y };
  const isInWidth = point.x >= 0 && point.x <= pageRect.width;
  const isInHeight = point.y >= 0 && point.y <= pageRect.height;

  return isInWidth && isInHeight ? movePoint(point, pageRect, size) : undefined;
}
