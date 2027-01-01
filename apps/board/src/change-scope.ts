import { z } from 'zod';

// Since when a state of this computer counts as changed.
export const CHANGE_SCOPE = z.enum(['branch', 'uncommitted', 'commit', 'question', 'visit']);

export type ChangeScope = z.infer<typeof CHANGE_SCOPE>;

export const CHANGES_PATH = '/changes';

// The page tells here when the person begins to look at it, and when they stop.
export const VISITS_PATH = '/visits';

// The page tells here what the pages in its frames used.
export const PAGE_USES_PATH = '/page-uses';

// The stream of the builds has an event with this name after each step of a comparison. Its data is the scope.
export const CHANGES_EVENT = 'changes';

export const VISIT = z.object({ isOpen: z.boolean() });

export const CHANGE_SCOPES = z.object({ scopes: z.array(CHANGE_SCOPE) });

// The path starts at the origin of the pages.
const EARLIER_STORYBOOK = z.object({ path: z.string(), prefix: z.string() });

export const LOCAL_CHANGES = z.object({
  // The states whose code changed, by their ID on the board. The prefix of a Storybook alone stands for code that
  // nearly every page of it needs.
  changedIds: z.array(z.string()),
  isDone: z.boolean(),
  // Why there is no answer.
  problem: z.string().nullable(),
  // The builds from before.
  storybooks: z.array(EARLIER_STORYBOOK),
  // The states that nobody saw yet. Nobody knows if their pages run the changed code.
  uncheckedIds: z.array(z.string()),
});

export type LocalChanges = z.infer<typeof LOCAL_CHANGES>;
