import type { Stories } from './screens.ts';
import type { WatchStories } from './use-stories.ts';

import { config } from './config.ts';
import { PAGES_ORIGIN, readAllStories } from './screens.ts';
import { STORIES_BUILT } from './stories-built.ts';

export async function readFolderStories(builds: ReadonlyMap<string, number>): Promise<Stories> {
  const stories = await readAllStories(
    config.storybooks.map(({ prefix }) => ({
      build: builds.get(prefix) ?? 0,
      listsUrl: `/${prefix}`,
      pagesUrl: `${PAGES_ORIGIN}/${prefix}`,
      prefix,
    })),
  );

  return { ...stories, version: null };
}

// The board with no server shows the built folders of this computer. Vite tells it of each new build.
export function watchFolders(onRead: Parameters<WatchStories>[0]): ReturnType<WatchStories> {
  const builds = new Map<string, number>();

  function readNewBuild(prefix: string): void {
    builds.set(prefix, (builds.get(prefix) ?? 0) + 1);
    onRead(readFolderStories(builds));
  }

  onRead(readFolderStories(builds));
  // Vite gives a module its hot API only where the code spells out `import.meta.hot`.
  import.meta.hot?.on(STORIES_BUILT, readNewBuild);

  return (): void => {
    import.meta.hot?.off(STORIES_BUILT, readNewBuild);
  };
}
