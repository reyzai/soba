import type { CDPSession } from '@vitest/browser-playwright';

import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { cdp } from 'vitest/browser';

import type { SavedPicture } from '#src/picture-cache.ts';

import { deletePictureCaches, PictureCache } from '#src/picture-cache.ts';

const FULL = 'full';
const PICTURE_BYTES = 1000;
const ROOM_FOR_TWO = 2500;
const LARGE_BYTES = 1_000_000;
const ROOM_FOR_TWO_LARGE = 2_500_000;
const MESSAGE = { catalog: 'apps/web', key: 'cancel' };

function toPicture(key = 'version 1', byteCount = PICTURE_BYTES): SavedPicture {
  return {
    editsText: '[]',
    image: new Blob([new Uint8Array(byteCount)], { type: 'image/jpeg' }),
    key,
    messages: [MESSAGE],
    page: { height: 1000, width: 1440 },
    points: [],
  };
}

async function hasPicture(cache: PictureCache, pageId: string): Promise<boolean> {
  return (await cache.read(pageId)) !== undefined;
}

// The clock of each picture stands one step after the one before.
async function saveInOrder(
  cache: PictureCache,
  [pageId, ...others]: readonly string[],
  time = 0,
): Promise<void> {
  if (pageId !== undefined) {
    vi.setSystemTime(time);
    await cache.save(pageId, toPicture());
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
  await new PictureCache('ada').save(FULL, toPicture());

  const read = await new PictureCache('ada').read(FULL);

  expect(read?.image.size).toBe(PICTURE_BYTES);
  expect(read?.image.type).toBe('image/jpeg');
  expect(read?.key).toBe('version 1');
  expect(read?.messages).toStrictEqual([MESSAGE]);
});

it('puts the picture of a new version in the place of the old one', async () => {
  const cache = new PictureCache('ada');

  await cache.save(FULL, toPicture('version 1'));
  await cache.save(FULL, toPicture('version 2'));

  const read = await cache.read(FULL);

  expect(read?.key).toBe('version 2');
});

it('drops the picture that it got longest ago first', async () => {
  const cache = new PictureCache('ada', ROOM_FOR_TWO);

  await saveInOrder(cache, ['full', 'empty', 'full', 'loading']);

  expect(await hasPicture(cache, 'full')).toBe(true);
  expect(await hasPicture(cache, 'empty')).toBe(false);
  expect(await hasPicture(cache, 'loading')).toBe(true);
});

// Without a size, the origin gets the room that the browser wants.
async function setDiskRoom(room: { readonly quotaSize?: number }): Promise<void> {
  const session: CDPSession = cdp();

  await session.send('Storage.overrideQuotaForOrigin', { origin: location.origin, ...room });
}

it('makes room on a full disk, and keeps the new picture', async () => {
  const cache = new PictureCache('ada');

  onTestFinished(async () => setDiskRoom({}));
  vi.setSystemTime(0);
  await cache.save('full', toPicture('version 1', LARGE_BYTES));
  vi.setSystemTime(1);
  await cache.save('empty', toPicture('version 1', LARGE_BYTES));

  await setDiskRoom({ quotaSize: ROOM_FOR_TWO_LARGE });
  vi.setSystemTime(2);
  await cache.save('loading', toPicture('version 1', LARGE_BYTES));

  expect(await hasPicture(cache, 'full')).toBe(false);
  expect(await hasPicture(cache, 'loading')).toBe(true);
});

it('gives another person nothing, and deletes what the person before them had', async () => {
  const ada = new PictureCache('ada');
  const grace = new PictureCache('grace');

  await ada.save(FULL, toPicture());

  expect(await hasPicture(grace, FULL)).toBe(false);

  await grace.save(FULL, toPicture());
  await grace.deleteOthers();

  expect(await hasPicture(grace, FULL)).toBe(true);
  expect(await hasPicture(ada, FULL)).toBe(false);
});

it('leaves nothing after a sign-out', async () => {
  await new PictureCache('ada').save(FULL, toPicture());
  await deletePictureCaches();

  expect(await caches.keys()).toStrictEqual([]);
});
