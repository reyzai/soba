import type { Point } from './fit-page.ts';

const SCROLLABLE_OVERFLOW = /auto|scroll/u;

// The box that a turn of the wheel at this point scrolls: the nearest one with room left.
export function scrollPage(by: Point, { x, y }: Point): void {
  let box = document.elementFromPoint(x, y);

  while (box !== null) {
    const { overflowX, overflowY } = getComputedStyle(box);
    const before = { left: box.scrollLeft, top: box.scrollTop };

    if (
      box === document.scrollingElement ||
      SCROLLABLE_OVERFLOW.test(`${overflowX} ${overflowY}`)
    ) {
      box.scrollBy({ behavior: 'instant', left: by.x, top: by.y });
    }

    if (box.scrollLeft !== before.left || box.scrollTop !== before.top) {
      return;
    }

    box = box.parentElement;
  }
}
