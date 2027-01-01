import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { PNG } from 'pngjs';
import { afterEach, beforeEach, expect, it } from 'vitest';

import type { ComparedBuild } from './compared-build.ts';
import type { DrawnPage } from './drawn-page.ts';

import { PictureStore } from './picture-store.ts';
import { StateComparison } from './state-comparison.ts';
import { RecordStore } from './state-records.ts';

const STATE = 'chart--full';
const SIZE = 120;
const PIXEL_SIZE = 4;
const MOST_DRAWS = 12;
const FEWEST_DRAWS = 4;

const WHITE = 255;
const GREY = 128;
const BLACK = 0;

// The shades of a line across the middle of a picture, from the top down.
const LINE = [BLACK, BLACK, WHITE];
const MOVED_LINE = [GREY, BLACK, GREY];
const NO_LINE = [WHITE, WHITE, WHITE];

type Line = readonly number[];

let folder: string;

async function drawLine(line: Line): Promise<Buffer> {
  const picture = new PNG({ height: SIZE, width: SIZE });
  const rowSize = SIZE * PIXEL_SIZE;
  const middle = (SIZE / 2) * rowSize;

  picture.data.fill(WHITE);

  for (const [row, shade] of line.entries()) {
    picture.data.fill(shade, middle + row * rowSize, middle + (row + 1) * rowSize);
  }

  return buffer(picture.pack().pipe(new PassThrough()));
}

function createBuild(name: string): ComparedBuild {
  return { code: null, folder: name, name, storyFiles: new Map([[STATE, 'chart.stories.ts']]) };
}

// Each build shows its lines one after the other, and then the last one again.
async function compareLines(
  before: readonly Line[],
  now: readonly Line[],
): Promise<{ changedIds: readonly string[]; drawCount: number }> {
  const draws = { before: 0, now: 0 };
  const lines = { before, now };

  const comparison = new StateComparison({
    draw: async ({ name }): Promise<DrawnPage> => {
      const side = name === 'before' ? 'before' : 'now';
      const line = lines[side][draws[side]] ?? lines[side].at(-1) ?? [];

      draws[side] += 1;

      return { classes: [], functions: [], picture: await drawLine(line) };
    },
    onProgress: (): void => undefined,
    pictures: new PictureStore(path.join(folder, 'pictures')),
    signal: new AbortController().signal,
    store: new RecordStore(path.join(folder, 'records'), 'chrome'),
  });

  const { changedIds } = await comparison.compare(createBuild('before'), createBuild('now'));

  return { changedIds, drawCount: draws.before + draws.now };
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'soba-comparison-'));
});

afterEach(async () => {
  await rm(folder, { force: true, recursive: true });
});

it('leaves out a page whose line moves by less than a pixel in some of its loads', async () => {
  const { changedIds } = await compareLines([LINE, LINE, LINE, MOVED_LINE], [MOVED_LINE]);

  expect(changedIds).toStrictEqual([]);
});

it('leaves out a page that differs from itself', async () => {
  const { changedIds } = await compareLines([NO_LINE, LINE, MOVED_LINE], [[GREY], [BLACK], LINE]);

  expect(changedIds).toStrictEqual([]);
});

it('names a page whose line moved for good, however little', async () => {
  const { changedIds, drawCount } = await compareLines([LINE], [MOVED_LINE]);

  expect(changedIds).toStrictEqual([STATE]);
  expect(drawCount).toBe(MOST_DRAWS);
});

it('draws a clear change only once more', async () => {
  const { changedIds, drawCount } = await compareLines([NO_LINE], [LINE]);

  expect(changedIds).toStrictEqual([STATE]);
  expect(drawCount).toBe(FEWEST_DRAWS);
});
