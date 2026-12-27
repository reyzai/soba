import { z } from 'zod';

// The page of a board reads this file of a version to learn which Storybooks it holds.
export const STORYBOOKS_FILE = 'storybooks.json';

export const STORYBOOKS = z.object({ prefixes: z.array(z.string()) });
