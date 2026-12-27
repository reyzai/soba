import { z } from 'zod';

const LONGEST_TITLE = 255;

export const PUBLICATION = z.object({
  // The git commit that the stories were built from. The live board of a person shows saves that no
  // commit holds yet, so it has none.
  commit: z
    .string()
    .regex(/^(?:[\da-f]{40}|[\da-f]{64})$/u)
    .optional(),
  // The git branch of a live board, for people to read. The name of the board does not tell it.
  title: z.string().max(LONGEST_TITLE).optional(),
});

export type Publication = z.infer<typeof PUBLICATION>;
