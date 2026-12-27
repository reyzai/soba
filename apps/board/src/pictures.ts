import { TaskQueue } from '@soba/bridge';

import type { SavedPicture } from './picture-cache.ts';

import { ExternalStore } from './external-store.ts';
import { deletePictureCaches, hasPictureCache, PictureCache } from './picture-cache.ts';

// About 250 pictures. The ones on the screen stay in any case.
const LARGEST_MEMORY_BYTES = 52_428_800;

// `editsText` holds the new texts of the team that the picture shows, and `messages` those of all its texts.
export interface Picture extends SavedPicture {
  // The browser has the picture ready, so it can take the place of its page.
  readonly isDrawn: boolean;
}

// By the key of the picture. `none` is a page without a picture, and nobody looked for an unknown key yet.
type KnownPictures = ReadonlyMap<string, Picture | 'none'>;

// The pictures that stand in the place of the pages. The ones of a server also stay for the next visit.
class Pictures {
  #cache: PictureCache | undefined;
  #personId: string | undefined;
  readonly #readKeys = new Set<string>();
  #shownKeys: ReadonlySet<string> = new Set();
  readonly #store = new ExternalStore<KnownPictures>(new Map());
  // Two writes never make room at the same time.
  readonly #writes = new TaskQueue();

  public readonly subscribe = this.#store.subscribe;

  public get state(): KnownPictures {
    return this.#store.state;
  }

  // The person is unknown without a server, and while the connection to it is away.
  public setPerson(personId: string | undefined): void {
    if (personId === undefined || personId === this.#personId || !hasPictureCache()) {
      return;
    }

    const cache = new PictureCache(personId);

    this.#cache = cache;
    this.#personId = personId;
    this.#writes.add(async () => cache.deleteOthers());
  }

  // Says which pictures the canvas needs now, and reads the ones of an earlier visit.
  public async show(keys: readonly string[]): Promise<void> {
    const cache = this.#cache;
    const unknownKeys = keys.filter((key) => !this.state.has(key) && !this.#readKeys.has(key));

    this.#shownKeys = new Set(keys);

    if (cache === undefined) {
      this.#update(unknownKeys.map((key) => [key, 'none']));
    } else {
      await Promise.all(unknownKeys.map(async (key) => this.#read(cache, key)));
    }
  }

  public save(key: string, picture: SavedPicture): void {
    const cache = this.#cache;

    this.#update([[key, { ...picture, isDrawn: false }]]);

    if (cache !== undefined) {
      this.#writes.add(async () => cache.save(key, picture));
    }
  }

  public markDrawn(key: string): void {
    const picture = this.state.get(key);

    if (picture !== undefined && picture !== 'none' && !picture.isDrawn) {
      this.#update([[key, { ...picture, isDrawn: true }]]);
    }
  }

  // The browser cannot show the picture.
  public drop(key: string): void {
    this.#update([[key, 'none']]);
  }

  // For a sign-out. Nothing stays, also not for the next visit.
  public async deleteAll(): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();

    this.#cache = undefined;
    this.#store.update(new Map([...this.#shownKeys].map((key) => [key, 'none'])));
    this.#writes.add(deletePictureCaches);

    this.#writes.add(async () => {
      await Promise.resolve();
      resolve(undefined);
    });

    await promise;
  }

  async #read(cache: PictureCache, key: string): Promise<void> {
    this.#readKeys.add(key);

    const picture = await this.#readSaved(cache, key);

    this.#readKeys.delete(key);

    // The page can give a newer picture in the meantime.
    if (!this.state.has(key)) {
      this.#update([[key, picture === undefined ? 'none' : { ...picture, isDrawn: false }]]);
    }
  }

  async #readSaved(cache: PictureCache, key: string): Promise<SavedPicture | undefined> {
    try {
      return await cache.read(key);
    } catch {
      // The page loads, as at the first visit.
      return undefined;
    }
  }

  #update(changes: readonly (readonly [string, Picture | 'none'])[]): void {
    if (changes.length === 0) {
      return;
    }

    const known = new Map(this.state);

    for (const [key, picture] of changes) {
      known.delete(key);
      known.set(key, picture);
    }

    this.#makeRoom(known);
    this.#store.update(known);
  }

  // The oldest picture goes first.
  #makeRoom(known: Map<string, Picture | 'none'>): void {
    let byteCount = 0;

    for (const [key, picture] of [...known].toReversed()) {
      byteCount += picture === 'none' ? 0 : picture.image.size;

      if (byteCount > LARGEST_MEMORY_BYTES && !this.#shownKeys.has(key)) {
        known.delete(key);
      }
    }
  }
}

export const pictures = new Pictures();
