import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pRetry from 'p-retry';

import type { StorybookApp } from './storybook-builds.ts';

import { toBoardAddress } from './board-address.ts';
import { findGitBranch } from './git-branch.ts';
import { openLiveBoard } from './open-board.ts';
import { publishStories } from './publish-stories.ts';
import { printFailure, runAndPrintFailure } from './run-command.ts';
import { readOutput } from './run-program.ts';
import { signIn } from './sign-in.ts';
import { StorybookBuilds } from './storybook-builds.ts';
import { UnavailableError } from './unavailable-error.ts';
import { waitForStop } from './wait-for-stop.ts';
import { watchSources } from './watch-sources.ts';

// The waits double, so with the first one of 5 seconds the last try comes after about 2.5 minutes.
const RETRIES = 5;

interface ShareOptions {
  readonly address: string;
  // How long the command waits before it publishes again to a server that gives no answer.
  readonly firstRetryMs: number;
  // How long the files rest before a build.
  readonly restMs: number;
  readonly storybooks: readonly StorybookApp[];
}

class BranchShare {
  readonly #address: string;
  readonly #builds: StorybookBuilds;
  readonly #firstRetryMs: number;
  #published = '';

  public constructor({ address, firstRetryMs }: ShareOptions, builds: StorybookBuilds) {
    this.#address = address;
    this.#builds = builds;
    this.#firstRetryMs = firstRetryMs;
  }

  public async publishChanges(): Promise<void> {
    const branch = await findGitBranch();

    await this.#builds.buildChanged();

    const state = `${branch} ${this.#builds.state}`;

    if (state === this.#published) {
      return;
    }

    if ((await findGitBranch()) !== branch) {
      throw new Error('The branch changed during the build, so nothing is published.');
    }

    await signIn(this.#address);

    await pRetry(async () => this.#publish(branch), {
      minTimeout: this.#firstRetryMs,
      onFailedAttempt: ({ error, retriesLeft }) => {
        if (retriesLeft > 0) {
          printFailure(error);
          process.stderr.write('Trying again.\n');
        }
      },
      retries: RETRIES,
      shouldRetry: ({ error }) => error instanceof UnavailableError,
    });

    this.#published = state;
  }

  async #publish(branch: string): Promise<void> {
    const { name, server } = await openLiveBoard(this.#address, branch);

    try {
      const { uploadedCount } = await publishStories(server, this.#builds.storybooks);
      const link = toBoardAddress(this.#address, name);

      process.stderr.write(`Published ${branch}, ${uploadedCount} new files: ${link}\n`);
      process.stderr.write('Your next save publishes again. Press Ctrl+C to stop.\n');
    } finally {
      server.close();
    }
  }
}

async function publishEachChange(options: ShareOptions, builds: StorybookBuilds): Promise<never> {
  const share = new BranchShare(options, builds);

  const publications = new WritableStream<Date>({
    write: async (): Promise<void> => {
      const isDone = await runAndPrintFailure(async () => share.publishChanges());

      if (!isDone) {
        process.stderr.write('Your next save tries again. Press Ctrl+C to stop.\n');
      }
    },
  });

  const repository = await readOutput('git', ['rev-parse', '--show-toplevel']);

  await watchSources({ repository, restMs: options.restMs }).pipeTo(publications);

  throw new Error('The watch of your files ended. Run the command again.');
}

// Publishes the branch now, and after each change, until somebody ends the command.
export async function startSharing(options: ShareOptions): Promise<void> {
  await findGitBranch();
  await signIn(options.address);

  const outputFolder = await mkdtemp(path.join(tmpdir(), 'soba-share-'));
  const builds = new StorybookBuilds(options.storybooks, outputFolder);

  const [end] = await Promise.allSettled([
    Promise.race([publishEachChange(options, builds), waitForStop()]),
  ]);

  await builds.stop();
  await rm(outputFolder, { force: true, recursive: true });

  if (end.status === 'rejected') {
    throw end.reason;
  }

  process.kill(process.pid, end.value);
}
