import { z } from 'zod';

import type { StateNames } from '#src/state-names.ts';

import { toTitle } from '#src/place-href.ts';

const STORY = z.object({
  id: z.string(),
  // The story file, from the folder of the app.
  importPath: z.string().optional(),
  name: z.string(),
  title: z.string(),
});

// The `index.json` of a built Storybook.
export const STORY_INDEX = z.object({ entries: z.record(z.string(), STORY) });

type StoryIndex = z.infer<typeof STORY_INDEX>;

export interface StoryState {
  // The prefix of its Storybook and the ID of its story.
  readonly id: string;
  readonly importPath: string | undefined;
  readonly name: string;
  readonly page: string;
}

// The states under the names that the board shows.
export function listStoryStates(
  { entries }: StoryIndex,
  prefix: string,
  names: StateNames,
): StoryState[] {
  const stories = Object.values(entries);
  const titles = stories.map(({ title }) => title);

  return stories.map(({ id, importPath, name, title }) => ({
    id: `${prefix}/${id}`,
    importPath,
    name: names.toSentenceCase(name),
    page: toTitle(names.toPath(title, titles)),
  }));
}
