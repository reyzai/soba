import { watch } from 'node:fs';

import { IgnoredFiles } from './ignored-files.ts';

interface WatchOptions {
  // The root of a git repository.
  readonly repository: string;
  // How long the files rest after a change before the stream tells it.
  readonly restMs: number;
}

// Tells when the sources changed and then rested.
class FileChanges {
  readonly #changedFiles = new Set<string>();
  readonly #ignored: IgnoredFiles;
  readonly #restMs: number;
  #hasRested = false;
  #refresh: Promise<unknown> | undefined;
  #rest: NodeJS.Timeout | undefined;
  #rested = Promise.withResolvers<undefined>();

  public constructor({ repository, restMs }: WatchOptions) {
    this.#ignored = new IgnoredFiles(repository);
    this.#restMs = restMs;
  }

  public async start(): Promise<void> {
    await this.#ignored.read();
  }

  public add(file: string): void {
    if (this.#ignored.has(file)) {
      return;
    }

    this.#changedFiles.add(file);

    // The change can come with a new folder that Git ignores, and a program can write into that one
    // without an end.
    if (this.#rest === undefined) {
      this.#refresh = Promise.allSettled([this.#ignored.read()]);
    }

    // The files move again before anybody asked, such as during a build.
    if (this.#hasRested) {
      this.#reset();
    }

    clearTimeout(this.#rest);

    this.#rest = setTimeout(() => {
      this.#hasRested = true;
      this.#rest = undefined;
      this.#rested.resolve(undefined);
    }, this.#restMs);
  }

  public async waitForRest(): Promise<void> {
    await this.#rested.promise;
    await this.#refresh;

    const isSourceChanged = [...this.#changedFiles].some((file) => !this.#ignored.has(file));

    this.#changedFiles.clear();
    this.#reset();

    if (!isSourceChanged) {
      await this.waitForRest();
    }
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
export function watchSources(options: WatchOptions): ReadableStream<Date> {
  const changes = new FileChanges(options);
  const watches = new AbortController();

  return new ReadableStream(
    {
      cancel: (): void => {
        watches.abort();
      },
      pull: async (stream): Promise<void> => {
        await changes.waitForRest();
        stream.enqueue(new Date());
      },
      start: async (stream): Promise<void> => {
        // Without its watches the command would run on, and publish nothing.
        function endWatch(cause: unknown): void {
          watches.abort();

          stream.error(
            new Error('The watch of your files ended. Run the command again.', { cause }),
          );
        }

        await changes.start();

        const watcher = watch(
          options.repository,
          { recursive: true, signal: watches.signal },
          (_event, file) => {
            changes.add(file ?? '');
          },
        );

        watcher.on('error', endWatch);
        stream.enqueue(new Date());
      },
    },
    { highWaterMark: 0 },
  );
}
