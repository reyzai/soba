import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

import { readBoardMetadata } from '#server/board-metadata.ts';

const PREFIX = 'unread-mentions/';
const SAVED_COUNTS = 'saved-unread-mention-counts';

const METADATA = z.object({ count: z.coerce.number() });

// The number of threads with an unread mention, by the ID of the person.
type Counts = Readonly<Record<string, number>>;

function pickPeople(counts: Counts, isPicked: (personId: string) => boolean): Counts {
  return Object.fromEntries(Object.entries(counts).filter(([personId]) => isPicked(personId)));
}

/*
 * An empty R2 object per person and board. The list of projects reads the ones of a person in one request, so it
 * wakes no board to count. A person without an unread mention has none.
 */
export class UnreadMentionCounts {
  readonly #boardName: string;
  readonly #storage: DurableObjectStorage;
  readonly #stories: R2Bucket;

  public constructor(storage: DurableObjectStorage, stories: R2Bucket, boardName: string) {
    this.#boardName = boardName;
    this.#storage = storage;
    this.#stories = stories;
  }

  public isSaved(counts: Counts): boolean {
    return isDeepStrictEqual(counts, this.#saved);
  }

  // Each count that R2 took is a saved one, also when it refused that of another person.
  public async save(counts: Counts): Promise<void> {
    const saved = this.#saved;
    const people = Object.keys({ ...saved, ...counts });

    const changed = people.filter((personId) => counts[personId] !== saved[personId]);

    const writes = await Promise.allSettled(
      changed.map(async (personId) => this.#write(personId, counts[personId])),
    );

    const failedIds = new Set(changed.filter((_id, index) => writes[index]?.status === 'rejected'));

    this.#storage.kv.put(SAVED_COUNTS, {
      ...pickPeople(saved, (personId) => failedIds.has(personId)),
      ...pickPeople(counts, (personId) => !failedIds.has(personId)),
    });

    const failure = writes.find(({ status }) => status === 'rejected');

    if (failure?.status === 'rejected') {
      throw failure.reason;
    }
  }

  get #saved(): Counts {
    return this.#storage.kv.get<Counts>(SAVED_COUNTS) ?? {};
  }

  async #write(personId: string, count: number | undefined): Promise<void> {
    const key = `${PREFIX}${personId}/${this.#boardName}`;

    await (count === undefined
      ? this.#stories.delete(key)
      : this.#stories.put(key, null, { customMetadata: { count: String(count) } }));
  }
}

// By the name of the board.
export async function readUnreadMentionCounts(
  stories: R2Bucket,
  personId: string,
): Promise<ReadonlyMap<string, number>> {
  const metadata = await readBoardMetadata(stories, `${PREFIX}${personId}/`, METADATA);

  return new Map([...metadata].map(([name, { count }]) => [name, count]));
}
