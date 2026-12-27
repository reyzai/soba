import { z } from 'zod';

const STORY = z.object({
  id: z.string(),
  // The story file, from the folder of the app.
  importPath: z.string().optional(),
  name: z.string(),
  tags: z.string().array(),
  title: z.string(),
});

// The `index.json` of a built Storybook.
export const STORY_INDEX = z.object({ entries: z.record(z.string(), STORY) });

export type StoryIndex = z.infer<typeof STORY_INDEX>;
