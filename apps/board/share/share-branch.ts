import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { StorybookApp } from './storybook-builds.ts';

import { toBoardAddress } from './board-address.ts';
import { followSources } from './follow-sources.ts';
import { findGitBranch } from './git-branch.ts';
import { findGitRepository } from './git-repository.ts';
import { openLiveBoard } from './open-board.ts';
import { publishStories } from './publish-stories.ts';
import { retryUnavailable } from './retry-unavailable.ts';
import { signIn } from './sign-in.ts';
import { StorybookBuilds } from './storybook-builds.ts';

interface ShareOptions {
  readonly address: string;
  // The first wait before the command publishes again to a server that gives no answer. Each next one doubles.
  readonly firstRetryMs: number;
  // How long the files rest before a build.
  readonly restMs: number;
  // Each build reads the settings again, so a corrected one counts.
  readonly readApps: () => Promise<readonly StorybookApp[]>;
}

class BranchShare {
  readonly #address: string;
  readonly #builds: StorybookBuilds;
  readonly #firstRetryMs: number;
  #published = '';
  readonly #readApps: ShareOptions['readApps'];

  public constructor({ address, firstRetryMs, readApps }: ShareOptions, builds: StorybookBuilds) {
    this.#address = address;
    this.#builds = builds;
    this.#firstRetryMs = firstRetryMs;
    this.#readApps = readApps;
  }

  public async publishChanges(): Promise<void> {
    const branch = await findGitBranch();

    await this.#builds.buildChanged(await this.#readApps());

    const state = `${branch} ${this.#builds.state}`;

    if (state === this.#published) {
      return;
    }

    if ((await findGitBranch()) !== branch) {
      throw new Error('The branch changed during the build, so nothing is published.');
    }

    await signIn(this.#address);

    await retryUnavailable(async () => this.#publish(branch), this.#firstRetryMs);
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

// Publishes the branch now, and after each change, until somebody ends the command.
export async function startSharing(options: ShareOptions): Promise<void> {
  const repository = await findGitRepository();

  await findGitBranch();
  await signIn(options.address);

  const outputFolder = await mkdtemp(path.join(tmpdir(), 'soba-share-'));
  const builds = new StorybookBuilds({ outputFolder });
  const share = new BranchShare(options, builds);

  const [end] = await Promise.allSettled([
    followSources({
      builds,
      repository,
      restMs: options.restMs,
      run: async () => share.publishChanges(),
    }),
  ]);

  await rm(outputFolder, { force: true, recursive: true });

  if (end.status === 'rejected') {
    throw end.reason;
  }

  process.kill(process.pid, end.value);
}
