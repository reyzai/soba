import type { StateNames } from '#src/state-names.ts';
import type { StoryIndex } from '#src/story-index.ts';

import { toTitle } from '#src/place-href.ts';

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
