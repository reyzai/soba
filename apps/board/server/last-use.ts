import { isLiveBoard } from '#server/live-board.ts';
import { RETENTION_MS } from '#server/retention.ts';

const LAST_USE = 'last-use';

// The time of the last publish of a live board, or of the end of the last visit. The board of a branch has none, because CI
// deletes it with its branch.
export class LastUse {
  readonly #boardName: string;
  readonly #storage: DurableObjectStorage;

  public constructor(storage: DurableObjectStorage, boardName: string) {
    this.#boardName = boardName;
    this.#storage = storage;
  }

  public save(): void {
    if (isLiveBoard(this.#boardName)) {
      this.#storage.kv.put(LAST_USE, Date.now());
    }
  }

  public delete(): void {
    this.#storage.kv.delete(LAST_USE);
  }

  public readExpiry(): number | undefined {
    const lastUse = this.#storage.kv.get<number>(LAST_USE);

    return lastUse === undefined ? undefined : lastUse + RETENTION_MS;
  }
}
