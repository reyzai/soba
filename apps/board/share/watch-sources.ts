import { watch } from 'node:fs';
import path from 'node:path';

import { findSources } from './find-sources.ts';

// An install changes far more files than this, and always a source among them.
const MAX_CHANGED_PATHS = 10_000;

interface WatchOptions {
  // Folders of one git repo.
  readonly folders: readonly string[];
  // How long the files rest after a change before the stream tells it.
  readonly restMs: number;
}

// Tells which files changed, once they rested.
class FileChanges {
  readonly #paths = new Set<string>();
  readonly #restMs: number;
  #hasRested = false;
  #rest: NodeJS.Timeout | undefined;
  #rested = Promise.withResolvers<undefined>();

  public constructor(restMs: number) {
    this.#restMs = restMs;
  }

  public add(changedPath: string): void {
    if (this.#paths.size < MAX_CHANGED_PATHS) {
      this.#paths.add(changedPath);
    }

    // The files move again before anybody asked, such as during a build.
    if (this.#hasRested) {
      this.#reset();
    }

    clearTimeout(this.#rest);

    this.#rest = setTimeout(() => {
      this.#hasRested = true;
      this.#rested.resolve(undefined);
    }, this.#restMs);
  }

  public async waitForRest(): Promise<readonly string[]> {
    await this.#rested.promise;
    this.#reset();

    const paths = [...this.#paths];

    this.#paths.clear();

    return paths;
  }

  #reset(): void {
    this.#hasRested = false;
    this.#rested = Promise.withResolvers();
  }
}

/*
 * Gives one item now and one after each change of a file that git does not ignore. The system reports
 * the changes, so a watch without a change takes no processor time.
 */
export function watchSources({ folders, restMs }: WatchOptions): ReadableStream<Date> {
  const [repoFolder = '.'] = folders;
  const changes = new FileChanges(restMs);
  const watches = new AbortController();

  async function waitForSource(): Promise<void> {
    const sources = await findSources(repoFolder, await changes.waitForRest());

    if (sources.length === 0) {
      await waitForSource();
    }
  }

  return new ReadableStream(
    {
      cancel: (): void => {
        watches.abort();
      },
      pull: async (stream): Promise<void> => {
        await waitForSource();
        stream.enqueue(new Date());
      },
      start: (stream): void => {
        for (const folder of folders) {
          const options = { recursive: true, signal: watches.signal };

          const watcher = watch(folder, options, (_event, file) => {
            changes.add(path.join(folder, file ?? ''));
          });

          // Without its watches the command would run on, and publish nothing.
          watcher.on('error', (cause) => {
            watches.abort();

            stream.error(
              new Error('The watch of your files ended. Run the command again.', { cause }),
            );
          });
        }

        stream.enqueue(new Date());
      },
    },
    { highWaterMark: 0 },
  );
}
