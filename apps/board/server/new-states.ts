import { z } from 'zod';

import type { PublishedVersion } from '#server/state-ids.ts';

import { readBoardMetadata } from '#server/board-metadata.ts';
import { findProjectId } from '#server/project-board.ts';
import { ProjectStore } from '#server/project-store.ts';
import { readStateIds } from '#server/state-ids.ts';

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
