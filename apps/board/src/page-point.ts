import type { Point } from '@soba/bridge';
import type { MouseEvent } from 'react';

// A page on the canvas has the scale of the zoom.
export function readScale(cover: HTMLElement): number {
  return cover.getBoundingClientRect().width / cover.clientWidth;
}

// The point in the pixels of the page, for an element that covers all of it.
export function toPagePoint({ clientX, clientY, currentTarget }: MouseEvent<HTMLElement>): Point {
  const { left, top } = currentTarget.getBoundingClientRect();
  const scale = readScale(currentTarget);

  return { x: (clientX - left) / scale, y: (clientY - top) / scale };
}
