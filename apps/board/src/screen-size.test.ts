import { describe, expect, it } from 'vitest';

import { describeSize, parseSizeName, toFreeSize, toPresetSize } from './screen-size.ts';

function readSize(name: string): NonNullable<ReturnType<typeof parseSizeName>> {
  const size = parseSizeName(name);

  if (size === undefined) {
    throw new Error(`${name} is no size.`);
  }

  return size;
}

describe('The name of a size', () => {
  it.for(['desktop', 'phone-long', 'tablet-900x1200', 'tablet-900x1200-long'])(
    'stays the same after a visit of its address: %s',
    (name) => {
      expect(readSize(name).name).toBe(name);
    },
  );

  it.for(['', 'watch', 'watch-900x1200', 'desktop-900', 'long'])(
    'is not one of a newer board or a broken link: %s',
    (name) => {
      expect(parseSizeName(name)).toBeUndefined();
    },
  );

  it('is that of a configured size when a free one is the same', () => {
    const { height, width } = readSize('phone');

    expect(toFreeSize(readSize('desktop'), { height, width }).name).toBe('phone');
  });
});

it('gives a page no size that a person cannot drag it to', () => {
  expect(readSize('desktop-1x1')).toMatchObject({ height: 320, width: 320 });
  expect(readSize('desktop-99999x99999')).toMatchObject({ height: 6000, width: 2560 });
});

it('says only the width at full height, because its content gives the height', () => {
  expect(describeSize(readSize('desktop-900x1200'))).toBe('900 x 1200');
  expect(describeSize(readSize('desktop-900x1200-long'))).toBe('900 wide');
});

it('keeps the full height with another configured size', () => {
  expect(toPresetSize(readSize('phone').preset, true).name).toBe('phone-long');
});
