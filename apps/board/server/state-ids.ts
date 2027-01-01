import type { z } from 'zod';

import { STORYBOOKS, STORYBOOKS_FILE } from '#share/storybooks-file.ts';
import { STORY_INDEX } from '#src/story-index.ts';

export interface PublishedVersion {
  readonly board: string;
  readonly version: string;
}

async function readFile<Schema extends z.ZodType>(
  { BOARDS, STORIES }: Env,
  { board, version }: PublishedVersion,
  file: { readonly path: string; readonly schema: Schema },
): Promise<z.infer<Schema> | null> {
  const key = await BOARDS.getByName(board).findFileKey(version, file.path);
  const object = key === undefined ? null : await STORIES.get(key);

  return object === null ? null : (file.schema.safeParse(await object.json()).data ?? null);
}

// The IDs of the states of a version, as the board has them. Null when a Storybook does not say its stories,
// because each state of it would then look new.
export async function readStateIds(
  env: Env,
  version: PublishedVersion,
): Promise<ReadonlySet<string> | null> {
  const list = await readFile(env, version, { path: STORYBOOKS_FILE, schema: STORYBOOKS });

  if (list === null) {
    return null;
  }

  const storybooks = await Promise.all(
    list.prefixes.map(async (prefix) => {
      const index = await readFile(env, version, {
        path: `${prefix}/index.json`,
        schema: STORY_INDEX,
      });

      return index === null
        ? null
        : Object.values(index.entries).map(({ id }) => `${prefix}/${id}`);
    }),
  );

  const known = storybooks.filter((ids) => ids !== null);

  return known.length === storybooks.length ? new Set(known.flat()) : null;
}
