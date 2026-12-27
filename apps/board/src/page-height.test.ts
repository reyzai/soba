import { MAX_PAGE_HEIGHT } from '@soba/config';
import { expect, it } from 'vitest';

import type { MeasuredHeight } from './page-height.ts';

import { measureHeight } from './page-height.ts';

const SCREEN = { height: 900, width: 1440 };
const HIDDEN = 600;
const ENDLESS = 100_000;
const MANY_TIMES = 20;
const FIRST_AND_GROWTHS = 4;

// The height after some messages of a page that hides this much at each height, as a list that loads more at
// its end.
function measurePage(times: number, hiddenHeight: number): MeasuredHeight | undefined {
  let measured = measureHeight(undefined, SCREEN, { hiddenHeight, page: SCREEN });

  for (let time = 1; time < times; time += 1) {
    const page = { height: measured?.height ?? 0, width: SCREEN.width };

    measured = measureHeight(measured, SCREEN, { hiddenHeight, page });
  }

  return measured;
}

it('is the height at which the page hides nothing', () => {
  expect(measurePage(1, HIDDEN)?.height).toBe(SCREEN.height + HIDDEN);
});

it('stops after three growths of a page with a part as high as the window', () => {
  const threeGrowths = measurePage(FIRST_AND_GROWTHS, HIDDEN);

  expect(measurePage(MANY_TIMES, HIDDEN)).toStrictEqual(threeGrowths);
});

it('goes on to the largest height for a list that loads more once all of it is in view', () => {
  let measured = measurePage(1, HIDDEN);

  for (let time = 1; time < MANY_TIMES; time += 1) {
    const page = { height: measured?.height ?? 0, width: SCREEN.width };

    measured = measureHeight(measured, SCREEN, { hiddenHeight: 0, page });
    measured = measureHeight(measured, SCREEN, { hiddenHeight: HIDDEN, page });
  }

  expect(measured?.height).toBe(MAX_PAGE_HEIGHT);
});

it('has a limit for a page that is very long at once', () => {
  expect(measurePage(1, ENDLESS)?.height).toBe(MAX_PAGE_HEIGHT);
});

it('ignores a page that still has the width of another size', () => {
  const known = { growthCount: 0, height: 1500 };
  const late = { hiddenHeight: 4000, page: { height: 900, width: 390 } };

  expect(measureHeight(known, SCREEN, late)).toBe(known);
});
