import { z } from 'zod';

// The first message of a page. It carries the port for all the others.
export const PAGE_OPENED = 'page-opened';

// The message after the load of a story and its presses.
export const LOAD_END = z.object({
  // A Storybook that was built before the pictures answers no `take-picture`.
  canTakePicture: z.boolean().default(false),
  // The error of the story. A story that shows its state has none.
  error: z.string().nullable(),
  // The page marked its messages during the presses, and a press can fail because of a mark.
  hasMarks: z.boolean().default(false),
  // Why a press of the story failed. The page then shows a state before the one of the story.
  pressError: z.string().nullable().default(null),
  type: z.literal('load-end'),
});
