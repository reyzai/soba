import { z } from 'zod';

export const CURSOR = z
  .int()
  .nonnegative()
  .default(0)
  .describe('The nextCursor of the answer before. Leave it out for the start.');

export const STATE_ID = z
  .string()
  .describe('The ID of a state from search_board, such as "shop/shop-cart--empty".');

export const THREAD_ID = z.int().positive().describe('The ID of a thread from list_comments.');

// Two boards can have a thread with the same ID.
export const BOARD = z
  .string()
  .optional()
  .describe(
    'The name of a board on the server, such as "branch:main". A board of another project starts with its ID, such as "press-kit:branch:main". Without a name, the board of the current git branch, or else the one of the default branch.',
  );
