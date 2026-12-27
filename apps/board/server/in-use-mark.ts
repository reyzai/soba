const PREFIX = 'in-use/';
const IS_SET = 'is-marked-in-use';

/*
 * An empty R2 object per board that somebody has open. The list of boards reads them all in one request,
 * so it wakes no board to ask who is there.
 */
export class InUseMark {
  readonly #boardName: string;
  readonly #storage: DurableObjectStorage;
  readonly #stories: R2Bucket;

  public constructor(storage: DurableObjectStorage, stories: R2Bucket, boardName: string) {
    this.#boardName = boardName;
    this.#storage = storage;
    this.#stories = stories;
  }

  public get isSet(): boolean {
    return this.#storage.kv.get<boolean>(IS_SET) ?? false;
  }

  // Only the alarm of the board calls this, and one alarm runs at a time.
  public async save(isInUse: boolean): Promise<void> {
    if (isInUse === this.isSet) {
      return;
    }

    const key = `${PREFIX}${this.#boardName}`;

    await (isInUse ? this.#stories.put(key, null) : this.#stories.delete(key));
    this.#storage.kv.put(IS_SET, isInUse);
  }
}

export async function listBoardsInUse(
  stories: R2Bucket,
  cursor?: string,
): Promise<readonly string[]> {
  const page = await stories.list(
    cursor === undefined ? { prefix: PREFIX } : { cursor, prefix: PREFIX },
  );

  const names = page.objects.map(({ key }) => key.slice(PREFIX.length));

  return page.truncated ? [...names, ...(await listBoardsInUse(stories, page.cursor))] : names;
}
