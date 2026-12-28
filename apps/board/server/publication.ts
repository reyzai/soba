import { z } from 'zod';

import { PROJECT_CLAIM } from '#server/project.ts';

const LONGEST_TITLE = 255;

export const PUBLICATION = PROJECT_CLAIM.extend({
  // The git commit that the stories were built from. The live board of a person shows saves that no
  // commit holds yet, so it has none.
  commit: z
    .string()
    .regex(/^(?:[\da-f]{40}|[\da-f]{64})$/u)
    .optional(),
  // The git branch of a live board, for people to read. The name of the board does not tell it.
  title: z.string().max(LONGEST_TITLE).optional(),
});

export type Publication = Pick<z.infer<typeof PUBLICATION>, 'commit' | 'title'>;
