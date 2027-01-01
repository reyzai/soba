import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { PNG } from 'pngjs';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { PictureStore } from './picture-store.ts';

const GREY = 200;
const VISIBLE_STEP = 6;
const LONGER = 3;
const WIDTH = 200;

let folder: string;
let store: PictureStore;

// Saves a small picture in one shade of grey, and answers its hash.
async function savePicture(shade: number, height = 2): Promise<string> {
  const picture = new PNG({ height, width: WIDTH });

  picture.data.fill(shade);

  const file = picture.pack().pipe(new PassThrough());

  return store.save(await buffer(file));
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'soba-pictures-'));
  store = new PictureStore(folder);
});

afterEach(async () => {
  await rm(folder, { force: true, recursive: true });
});

it('sees no difference in a step that a person cannot see', async () => {
  const picture = await savePicture(GREY);

  expect(await store.compare(picture, await savePicture(GREY + 1))).toBe('none');
  expect(await store.compare(picture, await savePicture(GREY + VISIBLE_STEP))).toBe('clear');
});

it('sees a page that got longer', async () => {
  expect(await store.compare(await savePicture(GREY), await savePicture(GREY, LONGER))).toBe(
    'clear',
  );
});

it('removes the pictures that no build needs', async () => {
  const kept = await savePicture(GREY);
  const old = await savePicture(0);

  await store.removeOthers(new Set([kept]));

  expect(await store.compare(old, await savePicture(1))).toBe('clear');
  expect(await store.compare(kept, await savePicture(GREY + 1))).toBe('none');
});
