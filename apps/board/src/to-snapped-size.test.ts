import { expect, it } from 'vitest';

import { config } from './config.ts';
import { toSnappedSize } from './to-snapped-size.ts';

const DISTANCE = 8;
const [{ height, width }] = config.viewports;

it('takes a configured width and height when a drag comes near to them', () => {
  expect(
    toSnappedSize({ height: height + DISTANCE, width: width - DISTANCE }, DISTANCE),
  ).toStrictEqual({
    height,
    width,
  });
});

it('leaves a size that is further away', () => {
  const free = { height: height + DISTANCE + 1, width: width - DISTANCE - 1 };

  expect(toSnappedSize(free, DISTANCE)).toStrictEqual(free);
});
