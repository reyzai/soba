import { z } from 'zod';

import { LOCAL_BOARD } from '#src/local-board.ts';

import { TEAM_BOARD } from './open-comment-board.ts';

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
    `"${LOCAL_BOARD}" is the board of this computer, and "${TEAM_BOARD}" the one that the server has for the current git branch, or else for the default branch. Another name is a board on the server, such as "branch:main". A board of another project starts with its ID, such as "press-kit:branch:main". Without a name, the board of this computer when it has comments, or else "${TEAM_BOARD}".`,
  );

export const BOARD_OF_THREAD = z
  .string()
  .describe(
    'The board that list_comments named for the thread. Another board can have the same ID.',
  );
