import type { PNG } from 'pngjs';

// `slight` is a difference that the same page can show between two loads.
export type PictureDifference = 'clear' | 'none' | 'slight';

// The bytes of a pixel: red, green, blue and its opacity.
const PIXEL_SIZE = 4;
const PARTS = [...new Uint8Array(PIXEL_SIZE).keys()];

// Chrome draws the edge of a letter a bit different from time to time. Nobody sees a step this small in a colour, from
// 0 to 255.
const COLOR_TOLERANCE = 3;

// A line that is thinner than a pixel can also get a colour that no pixel around it has. That is up to 3 in 100 of the
// pixels that differ, and most real changes have half of them or more.
const MOST_OTHER_COLORS = 0.1;

// So few pixels can differ by chance, whatever their colour.
const FEW_PIXELS = 100;

const STEPS = [-1, 0, 1] as const;

// Whether each colour of a pixel lies between the colours around the same place of the other picture. It does when a
// line moved by less than a pixel.
function isBetweenNeighbours(one: PNG, other: PNG, pixel: number): boolean {
  const { height, width } = one;
  const column = pixel % width;
  const row = Math.floor(pixel / width);

  const neighbours = STEPS.flatMap((down) =>
    STEPS.map((right) => ({ x: column + right, y: row + down })),
  ).filter(({ x, y }) => x >= 0 && x < width && y >= 0 && y < height);

  return PARTS.every((part) => {
    const value = one.data[pixel * PIXEL_SIZE + part] ?? 0;

    const around = neighbours.map(
      ({ x, y }) => other.data[(y * width + x) * PIXEL_SIZE + part] ?? 0,
    );

    return (
      value >= Math.min(...around) - COLOR_TOLERANCE &&
      value <= Math.max(...around) + COLOR_TOLERANCE
    );
  });
}

// Whether a picture has one colour alone.
export function isBlank({ data }: PNG): boolean {
  return data.every((value, at) => value === data[at % PIXEL_SIZE]);
}

function findOtherPixels(one: PNG, other: PNG): ReadonlySet<number> {
  const pixels = new Set<number>();

  for (const [at, value] of one.data.entries()) {
    if (Math.abs(value - (other.data[at] ?? 0)) > COLOR_TOLERANCE) {
      pixels.add(Math.floor(at / PIXEL_SIZE));
    }
  }

  return pixels;
}

export function comparePictures(one: PNG, other: PNG): PictureDifference {
  if (one.width !== other.width || one.height !== other.height) {
    return 'clear';
  }

  const pixels = findOtherPixels(one, other);

  if (pixels.size === 0) {
    return 'none';
  }

  if (pixels.size <= FEW_PIXELS) {
    return 'slight';
  }

  let othersLeft = pixels.size * MOST_OTHER_COLORS;

  for (const pixel of pixels) {
    if (!isBetweenNeighbours(one, other, pixel) || !isBetweenNeighbours(other, one, pixel)) {
      othersLeft -= 1;
    }

    if (othersLeft < 0) {
      return 'clear';
    }
  }

  return 'slight';
}
