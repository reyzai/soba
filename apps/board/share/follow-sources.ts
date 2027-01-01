import type { StorybookBuilds } from './storybook-builds.ts';
import type { StopSignal } from './wait-for-stop.ts';

import { runAndPrintFailure } from './run-command.ts';
import { waitForStop } from './wait-for-stop.ts';
import { watchSources } from './watch-sources.ts';

interface FollowOptions {
  // `run` uses them, and they end with the watch.
  readonly builds: StorybookBuilds;
  // The root of a git repository.
  readonly repository: string;
  // How long the files rest before the next run.
  readonly restMs: number;
  readonly run: () => Promise<void>;
}

async function runAfterEachChange({
  builds,
  repository,
  restMs,
  run,
}: FollowOptions): Promise<never> {
  const runs = new WritableStream<Date>({
    write: async (): Promise<void> => {
      await builds.waitAfterBuilds();

      const isDone = await runAndPrintFailure(run);

      if (!isDone) {
        process.stderr.write('Your next save tries again. Press Ctrl+C to stop.\n');
      }
    },
  });

  await watchSources({ repository, restMs }).pipeTo(runs);

  throw new Error('The watch of your files ended. Run the command again.');
}

// Calls `run` now and after each change of the repository. It answers the signal that ends the command,
// and the caller sends that one to its process after its own clean-up.
export async function followSources(options: FollowOptions): Promise<StopSignal> {
  try {
    return await Promise.race([runAfterEachChange(options), waitForStop()]);
  } finally {
    await options.builds.stop();
  }
}
