import { setInterval } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';

import type { Storybook, StoryFile } from './storybook.ts';

import { findStoryFiles } from './storybook.ts';

const CHECK_INTERVAL_MS = 500;

type FoundFiles = readonly StoryFile[] | null;

// A build can write its files one after the other, so it ends when two checks find the same files.
async function waitForBuild(
  storybooks: readonly Storybook[],
  knownFiles: FoundFiles,
): Promise<FoundFiles> {
  let files = await findStoryFiles(storybooks);

  for await (const checked of setInterval(CHECK_INTERVAL_MS, storybooks)) {
    const lastFiles = files;

    files = await findStoryFiles(checked);

    const isComplete = files !== null && isDeepStrictEqual(files, lastFiles);

    if (isComplete && !isDeepStrictEqual(files, knownFiles)) {
      break;
    }
  }

  return files;
}

/*
 * Gives one item now and one after each build. The stream looks for the next build only when its
 * reader asks, so the builds that end during an upload give one more upload, of the newest files.
 */
export function watchBuilds(storybooks: readonly Storybook[]): ReadableStream<Date> {
  let knownFiles: FoundFiles = null;

  return new ReadableStream(
    {
      pull: async (builds): Promise<void> => {
        knownFiles = await waitForBuild(storybooks, knownFiles);
        builds.enqueue(new Date());
      },
      start: async (builds): Promise<void> => {
        knownFiles = await findStoryFiles(storybooks);
        builds.enqueue(new Date());
      },
    },
    { highWaterMark: 0 },
  );
}
