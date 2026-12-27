import type { Stories } from './screens.ts';
import type { WatchStories } from './use-stories.ts';

import { BUILDS_PATH } from './builds-path.ts';
import { config } from './config.ts';
import { PAGES_ORIGIN, readAllStories } from './screens.ts';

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

// The board with no server shows the built folders of this computer, and reads each new build.
export function watchFolders(onRead: Parameters<WatchStories>[0]): ReturnType<WatchStories> {
  const builds = new Map<string, number>();
  const stream = new EventSource(BUILDS_PATH);

  function readNewBuild({ data: prefix }: MessageEvent<string>): void {
    builds.set(prefix, (builds.get(prefix) ?? 0) + 1);
    onRead(readFolderStories(builds));
  }

  // The stream is open first, so no build ends unseen between the first reading and the stream.
  stream.addEventListener('open', () => {
    onRead(readFolderStories(builds));
  });

  stream.addEventListener('message', readNewBuild);

  return (): void => {
    stream.close();
  };
}
