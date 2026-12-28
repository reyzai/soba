import type { Size } from '@soba/bridge';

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
  // The storage of the browser has it, or got it.
  readonly isStored: boolean;
}

// By the ID of the page. `none` is a page without a picture, and nobody looked for an unknown page yet.
type KnownPictures = ReadonlyMap<string, Picture | 'none'>;

// The pictures that stand in the place of the pages. The ones of a server also stay for the next visit.
class Pictures {
  #cache: PictureCache | undefined;
  #personId: string | undefined;
  readonly #readIds = new Set<string>();
  #shownIds: ReadonlySet<string> = new Set();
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
  public async show(pageIds: readonly string[]): Promise<void> {
    const cache = this.#cache;

    const unknownIds = pageIds.filter(
      (pageId) => !this.state.has(pageId) && !this.#readIds.has(pageId),
    );

    this.#shownIds = new Set(pageIds);

    if (cache === undefined) {
      this.#update(unknownIds.map((pageId) => [pageId, 'none']));
    } else {
      await Promise.all(unknownIds.map(async (pageId) => this.#read(cache, pageId)));
    }
  }

  // It goes to the storage of the browser once the browser has shown it.
  public save(pageId: string, picture: SavedPicture): void {
    this.#update([[pageId, { ...picture, isDrawn: false, isStored: false }]]);
  }

  // The page says which size its picture has, and only the browser knows it. A new picture can take the place of this
  // one in the meantime.
  public markDrawn(pageId: string, image: Blob, { height, width }: Size): void {
    const cache = this.#cache;
    const known = this.state.get(pageId);

    if (known === undefined || known === 'none' || known.image !== image) {
      return;
    }

    const { isDrawn: _isDrawn, isStored, ...picture } = known;

    if (picture.page.height !== height || picture.page.width !== width) {
      this.drop(pageId);

      return;
    }

    this.#update([[pageId, { ...picture, isDrawn: true, isStored: true }]]);

    if (cache !== undefined && !isStored) {
      this.#writes.add(async () => cache.save(pageId, picture));
    }
  }

  // The browser cannot show the picture, or the page gave none.
  public drop(pageId: string): void {
    this.#update([[pageId, 'none']]);
  }

  // For a sign-out. Nothing stays, also not for the next visit.
  public async deleteAll(): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();

    this.#cache = undefined;
    this.#store.update(new Map([...this.#shownIds].map((pageId) => [pageId, 'none'])));
    this.#writes.add(deletePictureCaches);

    this.#writes.add(async () => {
      await Promise.resolve();
      resolve(undefined);
    });

    await promise;
  }

  async #read(cache: PictureCache, pageId: string): Promise<void> {
    this.#readIds.add(pageId);

    const picture = await this.#readSaved(cache, pageId);

    this.#readIds.delete(pageId);

    // The page can give a newer picture in the meantime.
    if (!this.state.has(pageId)) {
      this.#update([
        [pageId, picture === undefined ? 'none' : { ...picture, isDrawn: false, isStored: true }],
      ]);
    }
  }

  async #readSaved(cache: PictureCache, pageId: string): Promise<SavedPicture | undefined> {
    try {
      return await cache.read(pageId);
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

    for (const [pageId, picture] of changes) {
      known.delete(pageId);
      known.set(pageId, picture);
    }

    this.#makeRoom(known);
    this.#store.update(known);
  }

  // The oldest picture goes first.
  #makeRoom(known: Map<string, Picture | 'none'>): void {
    let byteCount = 0;

    for (const [pageId, picture] of [...known].toReversed()) {
      byteCount += picture === 'none' ? 0 : picture.image.size;

      if (byteCount > LARGEST_MEMORY_BYTES && !this.#shownIds.has(pageId)) {
        known.delete(pageId);
      }
    }
  }
}

export const pictures = new Pictures();
