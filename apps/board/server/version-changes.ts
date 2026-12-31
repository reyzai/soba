import { z } from 'zod';

// The scopes that begin at a version which somebody has to name. A visit begins at the version that its person saw.
export const START_SCOPE = z.enum(['branch', 'uncommitted', 'commit', 'question']);

// Two versions of a state look the same when they have the same look. The computer that publishes compares the pages
// and gives the looks, by the ID of the state.
export const LOOKS = z.record(z.string(), z.string());

export type Looks = z.infer<typeof LOOKS>;

const VERSION_ID = z.string().regex(/^[\da-f]{64}$/u);

const SCOPE_START = z.object({
  before: VERSION_ID,
  // The later version of the comparison. Null for the one that has this start.
  now: VERSION_ID.nullable(),
  scope: START_SCOPE,
});

export type ScopeStart = z.infer<typeof SCOPE_START>;

export const SCOPE_STARTS = z.object({ starts: z.array(SCOPE_START) });

// Holds null when nobody compared the pages of both versions.
export const VERSION_CHANGES = z.object({ changedIds: z.array(z.string()).nullable() });

export const NEW_LOOKS = z.object({ looks: LOOKS });

// A state that only one version has is no changed one.
export function listChangedIds(before: Looks, now: Looks): string[] {
  return Object.entries(now).flatMap(([id, look]) => {
    const earlier = before[id];

    return earlier === undefined || earlier === look ? [] : [id];
  });
}
