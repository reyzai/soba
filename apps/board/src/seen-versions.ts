import { z } from 'zod';

import type { BoardVersion } from './screens.ts';

import { readSavedChoice, saveChoice } from './saved-choice.ts';

const STORAGE_KEY = 'soba-seen-versions';

// More than a project has. The oldest visit goes first.
const MAX_BOARDS = 200;

// A person who comes back earlier goes on with the same visit.
const LONGEST_PAUSE_MS = 600_000;

const SEEN_VERSION = z.object({
  board: z.string(),
  // The version at the end of the visit before this one.
  earlier: z.string().nullable(),
  seenAt: z.number(),
  version: z.string(),
});

const SEEN_VERSIONS = z.array(SEEN_VERSION);

type SeenVersion = z.infer<typeof SEEN_VERSION>;

function readSeenVersion(board: string): SeenVersion | undefined {
  return readSavedChoice(SEEN_VERSIONS, STORAGE_KEY)?.find((seen) => seen.board === board);
}

// The version that this person saw at the end of their last visit. Null on the first one.
export function findEarlierVersion(board: string): BoardVersion | null {
  const seen = readSeenVersion(board);

  if (seen === undefined) {
    return null;
  }

  const version = Date.now() - seen.seenAt >= LONGEST_PAUSE_MS ? seen.version : seen.earlier;

  return version === null ? null : { board, version };
}

export function saveSeenVersion({ board, version }: BoardVersion, earlier: string | null): void {
  const others = (readSavedChoice(SEEN_VERSIONS, STORAGE_KEY) ?? []).filter(
    (seen) => seen.board !== board,
  );

  const seen: SeenVersion = { board, earlier, seenAt: Date.now(), version };

  saveChoice(STORAGE_KEY, JSON.stringify([...others, seen].slice(-MAX_BOARDS)));
}
