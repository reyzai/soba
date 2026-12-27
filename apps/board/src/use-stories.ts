import { startTransition, useEffect, useState } from 'react';

import type { Stories } from './screens.ts';

import { readProblem } from './screens.ts';

// Reads the stories at the start and after each new build, until the caller stops it.
export type WatchStories = (onRead: (reading: Promise<Stories>) => void) => () => void;

async function readStories(reading: Promise<Stories>): Promise<Stories> {
  try {
    return await reading;
  } catch (error) {
    const problem = readProblem({ reason: error });

    // A version without its list of Storybooks is broken. A board without a version has no reading.
    return {
      flows: [],
      haveFlowsFailed: false,
      problem: problem === 'missing' ? 'failed' : problem,
      screens: [],
      version: null,
    };
  }
}

// Undefined until the first stories are here.
export function useStories(watchStories: WatchStories): Stories | undefined {
  const [stories, setStories] = useState<Stories>();

  useEffect(() => {
    let latest: Promise<Stories> | null = null;

    const stopWatch = watchStories((reading) => {
      latest = reading;

      startTransition(async () => {
        const read = await readStories(reading);

        // An older build can arrive after a newer one.
        if (reading === latest) {
          // A build that nobody can read leaves the last one on the screen.
          setStories((shown) =>
            read.screens.length === 0 && shown !== undefined
              ? { ...shown, problem: read.problem }
              : read,
          );
        }
      });
    });

    return (): void => {
      latest = null;
      stopWatch();
    };
  }, [watchStories]);

  return stories;
}
