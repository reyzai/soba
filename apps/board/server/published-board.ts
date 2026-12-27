import { z } from 'zod';

// A board of the list that the server gives to the switch.
export const PUBLISHED_BOARD = z.object({
  // The git commit that its stories were built from. A live board shows saves that no commit holds yet.
  commit: z.string().nullable(),
  // Somebody has it open.
  isInUse: z.boolean(),
  name: z.string(),
  // The name of the person whose live work it shows. A branch has none.
  owner: z.string().nullable(),
  ownerId: z.string().nullable(),
  publishedAt: z.iso.datetime(),
  // The git branch of a live board. The name of the board does not tell it.
  title: z.string().nullable(),
  version: z.string().nullable(),
});

export type PublishedBoard = z.infer<typeof PUBLISHED_BOARD>;
