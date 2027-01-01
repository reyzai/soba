import { z } from 'zod';

// The scopes that begin at a version which somebody has to name. A visit begins at the version that its person saw.
export const START_SCOPE = z.enum(['branch', 'uncommitted', 'commit', 'question']);

// Two versions of a state look the same when they have the same look. The computer that publishes compares the pages
// and gives the looks, by the ID of the state.
export const LOOKS = z.record(z.string(), z.string());

export type Looks = z.infer<typeof LOOKS>;

// The look of a state that nobody saw yet, when the changed code may be one that its page never runs.
export const UNKNOWN_LOOK = '';

const VERSION_ID = z.string().regex(/^[\da-f]{64}$/u);

const SCOPE_START = z.object({
  before: VERSION_ID,
  // The later version of the comparison. Null for the one that has this start.
  now: VERSION_ID.nullable(),
  scope: START_SCOPE,
});

export type ScopeStart = z.infer<typeof SCOPE_START>;

export const SCOPE_STARTS = z.object({ starts: z.array(SCOPE_START) });

export const NEW_LOOKS = z.object({ looks: LOOKS });

// How far the publisher is with a version. A server from before answers 404 to it, so it never takes the looks of some
// states for the ones of all.
export const NEW_COMPARISON = z.object({
  checkedCount: z.number(),
  hasFailed: z.boolean(),
  // Of the states that are compared.
  looks: LOOKS,
  stateCount: z.number(),
});

export type NewComparison = z.infer<typeof NEW_COMPARISON>;

export const SAVED_COMPARISON = NEW_COMPARISON.extend({ savedAt: z.number() });

export type SavedComparison = z.infer<typeof SAVED_COMPARISON>;

// A comparison of two versions that has no whole answer yet.
const PAIR_COMPARISON = z.object({
  changedIds: z.array(z.string()),
  checkedCount: z.number(),
  // Nobody knows if any other state changed.
  checkedIds: z.array(z.string()),
  // The answer is the one of an earlier version, because nobody started to compare this one.
  isEarlier: z.boolean(),
  stateCount: z.number(),
  // It stopped when its computer is gone.
  status: z.enum(['done', 'failed', 'running', 'stopped']),
});

export type PairComparison = z.infer<typeof PAIR_COMPARISON>;

export const VERSION_CHANGES = z.object({
  // Null until the pages of both versions are compared.
  changedIds: z.array(z.string()).nullable(),
  // Null for a whole answer, and while nobody compares.
  comparison: PAIR_COMPARISON.nullable().default(null),
});

export type VersionChanges = z.infer<typeof VERSION_CHANGES>;

export function isKnownLook(look: string | undefined): boolean {
  return look !== undefined && look !== UNKNOWN_LOOK;
}

// A state that only one version has is no changed one.
export function listChangedIds(before: Looks, now: Looks): string[] {
  return Object.entries(now).flatMap(([id, look]) => {
    const earlier = before[id];

    return isKnownLook(earlier) && isKnownLook(look) && earlier !== look ? [id] : [];
  });
}
