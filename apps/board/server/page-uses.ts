import { PAGE_USE } from '@soba/bridge/page-use';
import { z } from 'zod';

// The board sends the pages in parts.
export const MAX_PAGES = 20;

const MAX_ID_LENGTH = 500;
const STATE_ID = z.string().max(MAX_ID_LENGTH);

// A page that somebody looked at.
const SEEN_PAGE = PAGE_USE.extend({
  // The version of the page. The board of a computer has the name of a build here.
  build: z.string().max(MAX_ID_LENGTH),
  // The ID of its state on the board.
  id: STATE_ID,
});

export type SeenPage = z.infer<typeof SEEN_PAGE>;

export const SEEN_PAGES = z.object({ pages: z.array(SEEN_PAGE).max(MAX_PAGES) });

export const STATE_USE = PAGE_USE.pick({ classes: true, functions: true });

export type StateUse = z.infer<typeof STATE_USE>;

export const PAGE_USE_LIST = z.object({
  // The next request asks for the ones after it.
  last: z.number(),
  uses: z.array(STATE_USE.extend({ id: STATE_ID })),
});

export type PageUseList = z.infer<typeof PAGE_USE_LIST>;
