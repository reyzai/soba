import { CLIENT_CONFIG } from '@soba/config';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { ConfigFile } from './config-file.ts';

import { requirePersonId } from './access.ts';
import { toBoardAddress } from './board-address.ts';
import { readConfigFile } from './config-file.ts';
import { listStorybooks } from './configured-storybooks.ts';
import { followSources } from './follow-sources.ts';
import { findGitBranch } from './git-branch.ts';
import { findGitRepository } from './git-repository.ts';
import { openLiveBoard } from './open-board.ts';
import { publishStories } from './publish-stories.ts';
import { retryUnavailable } from './retry-unavailable.ts';
import { SavedTexts } from './saved-texts.ts';
import { signIn } from './sign-in.ts';
import { StorybookBuilds } from './storybook-builds.ts';

interface ShareOptions {
  readonly address: string;
  // The first wait before the command publishes again to a server that gives no answer. Each next one doubles.
  readonly firstRetryMs: number;
  // How long the files rest before a build.
  readonly restMs: number;
  // Writes the saved texts of the board into the message files.
  readonly takesTexts: boolean;
}

class BranchShare {
  readonly #address: string;
  readonly #builds: StorybookBuilds;
  readonly #firstRetryMs: number;
  readonly #texts: SavedTexts | undefined;
  #published = '';

  public constructor(
    { address, firstRetryMs }: ShareOptions,
    builds: StorybookBuilds,
    texts: SavedTexts | undefined,
  ) {
    this.#address = address;
    this.#builds = builds;
    this.#firstRetryMs = firstRetryMs;
    this.#texts = texts;
  }

  public async publishChanges(): Promise<void> {
    // Each build reads the settings again, so a corrected one counts.
    const [branch, configFile] = await Promise.all([findGitBranch(), readConfigFile()]);

    await this.#builds.buildChanged(listStorybooks(configFile));

    const settings = JSON.stringify(CLIENT_CONFIG.parse(configFile.config));
    const state = `${branch} ${this.#builds.state} ${settings}`;

    if (state === this.#published) {
      this.#texts?.writeAgain();

      return;
    }

    if ((await findGitBranch()) !== branch) {
      throw new Error('The branch changed during the build, so nothing is published.');
    }

    const board = await retryUnavailable(async () => {
      await signIn(this.#address);

      return this.#publish(branch, configFile);
    }, this.#firstRetryMs);

    this.#published = state;

    if (configFile.config.texts === undefined) {
      this.#texts?.close();
    } else {
      this.#texts?.follow({ branch, name: board });
    }
  }

  // Answers the name of the board.
  async #publish(branch: string, { config }: ConfigFile): Promise<string> {
    const { name, server } = await openLiveBoard({ address: this.#address, config }, branch);

    try {
      const { storybooks } = this.#builds;
      const { uploadedCount } = await publishStories(server, { config, storybooks });
      const link = toBoardAddress(this.#address, name);

      process.stderr.write(`Published ${branch}, ${uploadedCount} new files: ${link}\n`);
      process.stderr.write('Your next save publishes again. Press Ctrl+C to stop.\n');

      return name;
    } finally {
      server.close();
    }
  }
}

// Publishes the branch now, and after each change, until somebody ends the command.
export async function startSharing(options: ShareOptions): Promise<void> {
  const repository = await findGitRepository();

  await findGitBranch();
  requirePersonId(await signIn(options.address));

  const outputFolder = await mkdtemp(path.join(tmpdir(), 'soba-share-'));
  const builds = new StorybookBuilds({ outputFolder });
  const { address, firstRetryMs } = options;

  const texts = options.takesTexts
    ? new SavedTexts({ address, builds, firstRetryMs, repository })
    : undefined;

  const share = new BranchShare(options, builds, texts);

  const [end] = await Promise.allSettled([
    followSources({
      builds,
      repository,
      restMs: options.restMs,
      run: async () => share.publishChanges(),
    }),
  ]);

  texts?.close();
  await rm(outputFolder, { force: true, recursive: true });

  if (end.status === 'rejected') {
    throw end.reason;
  }

  process.kill(process.pid, end.value);
}
