import { SERVER_MESSAGE } from '#server/board-messages.ts';

import type { Stories } from './screens.ts';
import type { WatchStories } from './use-stories.ts';

import { BUILDS_PATH, COMMENT_EVENT } from './builds-path.ts';
import { CHANGES_EVENT } from './change-scope.ts';
import { config } from './config.ts';
import { localChanges } from './local-changes.ts';
import { PAGES_ORIGIN, readAllStories } from './screens.ts';
import { takeThreadMessage } from './threads.ts';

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

// The board with no server shows the built folders of this computer. It reads each new build, and each change of a
// comment.
export function watchFolders(onRead: Parameters<WatchStories>[0]): ReturnType<WatchStories> {
  const builds = new Map<string, number>();
  const stream = new EventSource(BUILDS_PATH);

  function readNewBuild({ data: prefix }: MessageEvent<string>): void {
    builds.set(prefix, (builds.get(prefix) ?? 0) + 1);
    onRead(readFolderStories(builds));
  }

  // The stream is open first, so no build ends unseen between the first reading and the stream.
  stream.addEventListener('open', () => {
    takeThreadMessage({ type: 'welcome' });
    onRead(readFolderStories(builds));
  });

  stream.addEventListener('message', readNewBuild);
  stream.addEventListener(CHANGES_EVENT, localChanges.readSoon);

  stream.addEventListener(COMMENT_EVENT, ({ data }: MessageEvent<string>) => {
    takeThreadMessage(SERVER_MESSAGE.parse(JSON.parse(data)));
  });

  return (): void => {
    stream.close();
  };
}
