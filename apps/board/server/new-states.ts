import { z } from 'zod';

import { readBoardMetadata } from '#server/board-metadata.ts';
import { findProjectId } from '#server/project-board.ts';
import { ProjectStore } from '#server/project-store.ts';
import { STORYBOOKS, STORYBOOKS_FILE } from '#share/storybooks-file.ts';
import { STORY_INDEX } from '#src/story-index.ts';

const PREFIX = 'new-states/';

// Each board takes two requests to R2, and one request to the Worker may send 1,000 of them.
const MAX_UPDATED_BOARDS = 400;

const METADATA = z.object({ count: z.coerce.number(), version: z.string() });
const STATE_IDS = z.array(z.string());

type NewStateCount = z.infer<typeof METADATA>;

interface NewStates {
  readonly ids: readonly string[];
  readonly version: string;
}

interface PublishedVersion {
  readonly board: string;
  readonly version: string;
}

function toKey(boardName: string): string {
  return `${PREFIX}${boardName}`;
}

// By the name of the board. Each count belongs to one version.
export async function readNewStateCounts(
  stories: R2Bucket,
): Promise<ReadonlyMap<string, NewStateCount>> {
  return readBoardMetadata(stories, PREFIX, METADATA);
}

async function writeNewStates(
  object: { readonly key: string; readonly stories: R2Bucket },
  { ids, version }: NewStates,
  onlyIf?: R2Conditional,
): Promise<void> {
  await object.stories.put(object.key, JSON.stringify(ids), {
    customMetadata: { count: String(ids.length), version },
    ...(onlyIf && { onlyIf }),
  });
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
async function readStateIds(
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

async function countNewStates(
  env: Env,
  published: PublishedVersion,
  baselineBoard: string,
): Promise<void> {
  const baselineVersion = await env.BOARDS.getByName(baselineBoard).readCurrentVersion();

  if (baselineVersion === undefined) {
    return;
  }

  const [ids, baselineIds] = await Promise.all([
    readStateIds(env, published),
    readStateIds(env, { board: baselineBoard, version: baselineVersion }),
  ]);

  if (ids !== null && baselineIds !== null) {
    await writeNewStates(
      { key: toKey(published.board), stories: env.STORIES },
      {
        ids: [...ids.difference(baselineIds)],
        version: published.version,
      },
    );
  }
}

// Takes the states that the default branch has now from the other boards of the project. It reads the saved IDs
// alone, and no stories of those boards.
async function dropMergedStates(env: Env, published: PublishedVersion): Promise<void> {
  const { STORIES } = env;

  const [baselineIds, counts] = await Promise.all([
    readStateIds(env, published),
    readNewStateCounts(STORIES),
  ]);

  if (baselineIds === null) {
    return;
  }

  const projectId = findProjectId(published.board);

  const boards = [...counts].flatMap(([name, { count }]) =>
    count > 0 && findProjectId(name) === projectId ? [name] : [],
  );

  await Promise.all(
    boards.slice(0, MAX_UPDATED_BOARDS).map(async (name) => {
      const key = toKey(name);
      const object = await STORIES.get(key);

      if (object === null) {
        return;
      }

      const { version } = METADATA.parse(object.customMetadata);
      const ids = STATE_IDS.parse(await object.json());
      const newIds = ids.filter((id) => !baselineIds.has(id));

      if (newIds.length < ids.length) {
        // A publish of that board in the meantime counted anew.
        await writeNewStates(
          { key, stories: STORIES },
          { ids: newIds, version },
          { etagMatches: object.etag },
        );
      }
    }),
  );
}

/*
 * One R2 object per board with the IDs of the states that the default branch does not have, and their number in
 * the metadata. The list of boards reads the numbers alone, so no browser reads stories to count.
 */
export async function saveNewStates(env: Env, published: PublishedVersion): Promise<void> {
  const baselineBoard = await new ProjectStore(env).findBaselineBoard(published.board);

  await (published.board === baselineBoard
    ? dropMergedStates(env, published)
    : countNewStates(env, published, baselineBoard));
}

export async function deleteNewStates(stories: R2Bucket, boardName: string): Promise<void> {
  await stories.delete(toKey(boardName));
}
