import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { SavedPicture } from '#src/picture-cache.ts';

import { deletePictureCaches, PictureCache } from '#src/picture-cache.ts';

const NEW_VERSION = 'https://pages.test/versions/new/web/iframe.html';
const OLD_VERSION = 'https://pages.test/versions/old/web/iframe.html';
const PICTURE_BYTES = 1000;
const ROOM_FOR_TWO = 2500;
const MESSAGE = { catalog: 'apps/web', key: 'cancel' };

function toKey(version: string, story: string): string {
  return `${version}?viewMode=story&id=${story} 1360x860`;
}

function toPicture(): SavedPicture {
  return {
    editsText: '[]',
    image: new Blob([new Uint8Array(PICTURE_BYTES)], { type: 'image/jpeg' }),
    messages: [MESSAGE],
  };
}

async function hasPicture(cache: PictureCache, key: string): Promise<boolean> {
  return (await cache.read(key)) !== undefined;
}

// The clock of each picture stands one step after the one before.
async function saveInOrder(
  cache: PictureCache,
  [key, ...others]: readonly string[],
  time = 0,
): Promise<void> {
  if (key !== undefined) {
    vi.setSystemTime(time);
    await cache.save(key, toPicture());
    await saveInOrder(cache, others, time + 1);
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(async () => {
  vi.useRealTimers();
  await deletePictureCaches();
});

it('gives a picture back at the next visit, with what it shows', async () => {
  const key = toKey(NEW_VERSION, 'full');

  await new PictureCache('ada').save(key, toPicture());

  const read = await new PictureCache('ada').read(key);

  expect(read?.image.size).toBe(PICTURE_BYTES);
  expect(read?.image.type).toBe('image/jpeg');
  expect(read?.messages).toStrictEqual([MESSAGE]);
});

it('drops the pictures of an old version first, also when the person saw another one later', async () => {
  const cache = new PictureCache('ada', ROOM_FOR_TWO);

  const first = toKey(NEW_VERSION, 'full');
  const old = toKey(OLD_VERSION, 'full');
  const last = toKey(NEW_VERSION, 'empty');

  await saveInOrder(cache, [first, old, last]);

  expect(await hasPicture(cache, first)).toBe(true);
  expect(await hasPicture(cache, old)).toBe(false);
  expect(await hasPicture(cache, last)).toBe(true);
});

it('gives another person nothing, and deletes what the person before them had', async () => {
  const key = toKey(NEW_VERSION, 'full');
  const ada = new PictureCache('ada');
  const grace = new PictureCache('grace');

  await ada.save(key, toPicture());

  expect(await hasPicture(grace, key)).toBe(false);

  await grace.save(key, toPicture());
  await grace.deleteOthers();

  expect(await hasPicture(grace, key)).toBe(true);
  expect(await hasPicture(ada, key)).toBe(false);
});

it('leaves nothing after a sign-out', async () => {
  await new PictureCache('ada').save(toKey(NEW_VERSION, 'full'), toPicture());
  await deletePictureCaches();

  expect(await caches.keys()).toStrictEqual([]);
});
