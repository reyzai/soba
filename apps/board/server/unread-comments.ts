import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

import type { InboxItem, UnreadItems } from '#server/inbox.ts';

import { readBoardMetadata } from '#server/board-metadata.ts';
import { INBOX_ITEM } from '#server/inbox.ts';
import { listObjects } from '#server/list-objects.ts';

// The names from the time when only a mention counted.
const PREFIX = 'unread-mentions/';
const SAVED_MARKS = 'saved-unread-mention-counts';

const METADATA = z.object({ count: z.coerce.number() });
const ITEMS = z.array(INBOX_ITEM);

// The Inbox shows the newest ones. The count holds them all.
const MAX_ITEMS_OF_BOARD = 20;

// Each board is one more request to R2.
const MAX_BOARDS = 40;

// A hash of the items of each person, so the board knows what R2 has and keeps no second copy.
type Marks = Readonly<Record<string, string>>;

function toMarks(items: UnreadItems): Marks {
  return Object.fromEntries(
    Object.entries(items).map(([personId, own]) => [
      personId,
      createHash('sha256').update(JSON.stringify(own)).digest('hex'),
    ]),
  );
}

function pickPeople(marks: Marks, isPicked: (personId: string) => boolean): Marks {
  return Object.fromEntries(Object.entries(marks).filter(([personId]) => isPicked(personId)));
}

/*
 * An R2 object per person and board. The Inbox and the list of projects read the ones of a person, so they wake no
 * board. A person without an unread thread has none.
 */
export class UnreadComments {
  readonly #boardName: string;
  readonly #storage: DurableObjectStorage;
  readonly #stories: R2Bucket;

  public constructor(storage: DurableObjectStorage, stories: R2Bucket, boardName: string) {
    this.#boardName = boardName;
    this.#storage = storage;
    this.#stories = stories;
  }

  public isSaved(items: UnreadItems): boolean {
    return isDeepStrictEqual(toMarks(items), this.#saved);
  }

  // What R2 took for one person is saved, also when it refused that of another one.
  public async save(items: UnreadItems): Promise<void> {
    const saved = this.#saved;
    const marks = toMarks(items);
    const people = Object.keys({ ...saved, ...marks });
    const changed = people.filter((personId) => marks[personId] !== saved[personId]);

    const writes = await Promise.allSettled(
      changed.map(async (personId) => this.#write(personId, items[personId])),
    );

    const failedIds = new Set(changed.filter((_id, index) => writes[index]?.status === 'rejected'));

    this.#storage.kv.put(SAVED_MARKS, {
      ...pickPeople(saved, (personId) => failedIds.has(personId)),
      ...pickPeople(marks, (personId) => !failedIds.has(personId)),
    });

    const failure = writes.find(({ status }) => status === 'rejected');

    if (failure?.status === 'rejected') {
      throw failure.reason;
    }
  }

  get #saved(): Marks {
    return this.#storage.kv.get<Marks>(SAVED_MARKS) ?? {};
  }

  async #write(personId: string, items: readonly InboxItem[] | undefined): Promise<void> {
    const key = `${PREFIX}${personId}/${this.#boardName}`;

    await (items === undefined
      ? this.#stories.delete(key)
      : this.#stories.put(key, JSON.stringify(items.slice(0, MAX_ITEMS_OF_BOARD)), {
          customMetadata: { count: String(items.length) },
        }));
  }
}

// The number of unread threads, by the name of the board.
export async function readUnreadCounts(
  stories: R2Bucket,
  personId: string,
): Promise<ReadonlyMap<string, number>> {
  const metadata = await readBoardMetadata(stories, `${PREFIX}${personId}/`, METADATA);

  return new Map([...metadata].map(([name, { count }]) => [name, count]));
}

interface UnreadBoards {
  // The boards that counted their unread threads before the Inbox, and saved no item.
  readonly formerBoards: readonly string[];
  readonly items: readonly InboxItem[];
}

export async function readUnreadItems(stories: R2Bucket, personId: string): Promise<UnreadBoards> {
  const prefix = `${PREFIX}${personId}/`;
  const objects = await listObjects(stories, { prefix });

  const { former = [], saved = [] } = Object.groupBy(objects, ({ size }) =>
    size === 0 ? 'former' : 'saved',
  );

  const newest = saved
    .toSorted((one, other) => other.uploaded.getTime() - one.uploaded.getTime())
    .slice(0, MAX_BOARDS);

  const items = await Promise.all(
    newest.map(async ({ key }) => {
      const object = await stories.get(key);

      // The person can look at the last thread of the board meanwhile.
      return object === null ? [] : ITEMS.parse(await object.json());
    }),
  );

  return {
    formerBoards: former.map(({ key }) => key.slice(prefix.length)),
    items: items.flat().toSorted((one, other) => other.createdAt.localeCompare(one.createdAt)),
  };
}
