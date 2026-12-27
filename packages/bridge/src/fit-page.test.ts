import { expect, it } from 'vitest';

import { fitPage } from './fit-page.ts';

it('leaves a page as it is in a place of its size', () => {
  const size = { height: 900, width: 1440 };

  expect(fitPage(size, size)).toStrictEqual({ scale: 1, x: 0, y: 0 });
});

it('shows a wide page as a whole in the middle of a narrow place', () => {
  const fit = fitPage({ height: 500, width: 1000 }, { height: 800, width: 500 });

  expect(fit).toStrictEqual({ scale: 0.5, x: 0, y: 275 });
});
