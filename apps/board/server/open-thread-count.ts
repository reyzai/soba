import { z } from 'zod';

import { listObjects } from '#server/list-objects.ts';

const PREFIX = 'open-threads/';
const SAVED_COUNT = 'saved-open-thread-count';

const METADATA = z.object({ count: z.coerce.number() });

/*
 * An empty R2 object per board with the number of its open threads. The list of projects reads them all in
 * one request, so it wakes no board to count.
 */
export class OpenThreadCount {
  readonly #boardName: string;
  readonly #storage: DurableObjectStorage;
  readonly #stories: R2Bucket;

  public constructor(storage: DurableObjectStorage, stories: R2Bucket, boardName: string) {
    this.#boardName = boardName;
    this.#storage = storage;
    this.#stories = stories;
  }

  // Undefined for a board from before the counts.
  public get saved(): number | undefined {
    return this.#storage.kv.get<number>(SAVED_COUNT);
  }

  public async save(count: number): Promise<void> {
    await this.#stories.put(`${PREFIX}${this.#boardName}`, null, {
      customMetadata: { count: String(count) },
    });

    this.#storage.kv.put(SAVED_COUNT, count);
  }

  public async delete(): Promise<void> {
    await this.#stories.delete(`${PREFIX}${this.#boardName}`);
    this.#storage.kv.delete(SAVED_COUNT);
  }
}

// By the name of the board.
export async function readOpenThreadCounts(
  stories: R2Bucket,
): Promise<ReadonlyMap<string, number>> {
  const objects = await listObjects(stories, { include: ['customMetadata'], prefix: PREFIX });

  return new Map(
    objects.map(({ customMetadata, key }) => [
      key.slice(PREFIX.length),
      METADATA.parse(customMetadata).count,
    ]),
  );
}
