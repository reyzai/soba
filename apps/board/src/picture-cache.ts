import { MESSAGE_ADDRESS } from '@soba/bridge/message-texts';
import { z } from 'zod';

import { readJson } from './read-json.ts';

// The pictures of the pages between two visits, in the storage that the browser gives to this address. So another
// server never sees them, and the name of the cache holds the person, so another person does not either.
const NAME_START = 'soba-pictures:';

// About 1,000 pictures.
const LARGEST_CACHE_BYTES = 209_715_200;

const BYTES_HEADER = 'x-soba-bytes';
const SAVED_AT_HEADER = 'x-soba-saved-at';

const DETAILS = z.object({ editsText: z.string(), messages: z.array(MESSAGE_ADDRESS) });

export interface SavedPicture extends z.infer<typeof DETAILS> {
  readonly image: Blob;
}

interface SavedEntry {
  readonly byteCount: number;
  readonly request: Request;
  readonly savedAt: number;
  // The address of one Storybook in one version, without the story.
  readonly version: string;
}

// The browser asks no server for this address.
function toAddress(key: string): string {
  return `/pictures?${new URLSearchParams({ of: key }).toString()}`;
}

function toVersion({ url }: Request): string {
  const [version = ''] = (new URL(url).searchParams.get('of') ?? '').split('?');

  return version;
}

// The requests hold the size and the time, so the browser reads no picture for this list.
async function listEntries(cache: Cache): Promise<readonly SavedEntry[]> {
  const requests = await cache.keys();

  return requests.map((request) => ({
    byteCount: Number(request.headers.get(BYTES_HEADER)),
    request,
    savedAt: Number(request.headers.get(SAVED_AT_HEADER)),
    version: toVersion(request),
  }));
}

// The version that got a picture longest ago goes first, and in it the oldest picture.
function listByAge(entries: readonly SavedEntry[]): readonly SavedEntry[] {
  const lastSaves = new Map<string, number>();

  for (const { savedAt, version } of entries) {
    lastSaves.set(version, Math.max(savedAt, lastSaves.get(version) ?? 0));
  }

  return entries.toSorted(
    (one, other) =>
      (lastSaves.get(one.version) ?? 0) - (lastSaves.get(other.version) ?? 0) ||
      one.savedAt - other.savedAt,
  );
}

async function makeRoom(cache: Cache, largestBytes: number): Promise<void> {
  const entries = await listEntries(cache);
  let byteCount = entries.reduce((sum, entry) => sum + entry.byteCount, 0);

  const surplus = listByAge(entries).filter((entry) => {
    const isSurplus = byteCount > largestBytes;

    if (isSurplus) {
      byteCount -= entry.byteCount;
    }

    return isSurplus;
  });

  await Promise.all(surplus.map(async ({ request }) => cache.delete(request)));
}

async function deleteCaches(keptName: string | null): Promise<void> {
  const names = await caches.keys();

  const others = names.filter((name) => name.startsWith(NAME_START) && name !== keptName);

  await Promise.all(others.map(async (name) => caches.delete(name)));
}

// A browser gives the storage only over HTTPS and on this computer, and it can refuse it. The pictures then last
// until the window closes.
export function hasPictureCache(): boolean {
  return 'caches' in globalThis;
}

export class PictureCache {
  readonly #largestBytes: number;
  readonly #name: string;

  public constructor(personId: string, largestBytes = LARGEST_CACHE_BYTES) {
    this.#largestBytes = largestBytes;
    this.#name = NAME_START + personId;
  }

  public async deleteOthers(): Promise<void> {
    await deleteCaches(this.#name);
  }

  public async read(key: string): Promise<SavedPicture | undefined> {
    const cache = await caches.open(this.#name);
    const answer = await cache.match(toAddress(key));
    const form = await answer?.formData();
    const image = form?.get('image');
    const { data: text } = z.string().safeParse(form?.get('details'));
    const details = readJson(DETAILS, text ?? 'null');

    return image instanceof Blob && details !== null ? { ...details, image } : undefined;
  }

  public async save(key: string, { image, ...details }: SavedPicture): Promise<void> {
    const cache = await caches.open(this.#name);
    const form = new FormData();

    form.set('details', JSON.stringify(details));
    form.set('image', image);

    const request = new Request(toAddress(key), {
      headers: { [BYTES_HEADER]: String(image.size), [SAVED_AT_HEADER]: String(Date.now()) },
    });

    await cache.put(request, new Response(form));

    await makeRoom(cache, this.#largestBytes);
  }
}

// A person who signs out leaves nothing of the pages behind.
export async function deletePictureCaches(): Promise<void> {
  if (hasPictureCache()) {
    await deleteCaches(null);
  }
}
