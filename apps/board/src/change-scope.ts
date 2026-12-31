import { z } from 'zod';

// Since when a state of this computer counts as changed.
export const CHANGE_SCOPE = z.enum(['branch', 'uncommitted', 'commit', 'question', 'visit']);

export type ChangeScope = z.infer<typeof CHANGE_SCOPE>;

export const CHANGES_PATH = '/changes';

// The page tells here when the person begins to look at it, and when they stop.
export const VISITS_PATH = '/visits';

// The stream of the builds has an event with this name after each step of a comparison. Its data is the scope.
export const CHANGES_EVENT = 'changes';

export const VISIT = z.object({ isOpen: z.boolean() });

export const CHANGE_SCOPES = z.object({ scopes: z.array(CHANGE_SCOPE) });

// The path starts at the origin of the pages.
const EARLIER_STORYBOOK = z.object({ path: z.string(), prefix: z.string() });

export const LOCAL_CHANGES = z.object({
  // The states that look different, by their ID on the board.
  changedIds: z.array(z.string()),
  checkedCount: z.number(),
  isDone: z.boolean(),
  // Why there is no answer.
  problem: z.string().nullable(),
  stateCount: z.number(),
  // The builds from before.
  storybooks: z.array(EARLIER_STORYBOOK),
});

export type LocalChanges = z.infer<typeof LOCAL_CHANGES>;
