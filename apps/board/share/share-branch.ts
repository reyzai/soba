import { CLIENT_CONFIG } from '@soba/config';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { ConfigFile } from './config-file.ts';

import { requirePersonId } from './access.ts';
import { toBoardAddress } from './board-address.ts';
import { CACHE_FOLDER, SHARE_FOLDER } from './cache-folder.ts';
import { SharedChanges } from './compare/shared-changes.ts';
import { SharedVersions } from './compare/shared-versions.ts';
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
import { watchCommits } from './watch-commits.ts';

interface ShareOptions {
  readonly address: string;
  // The first wait before the command publishes again to a server that gives no answer. Each next one doubles.
  readonly firstRetryMs: number;
  // How long the files rest before a build.
  readonly restMs: number;
  // Writes the saved texts of the board into the message files.
  readonly takesTexts: boolean;
}

interface BranchShareParts {
  readonly builds: StorybookBuilds;
  readonly changes: SharedChanges;
  readonly texts: SavedTexts | undefined;
}

class BranchShare {
  readonly #address: string;
  readonly #builds: StorybookBuilds;
  readonly #changes: SharedChanges;
  readonly #firstRetryMs: number;
  readonly #texts: SavedTexts | undefined;
  #published = '';

  public constructor(
    { address, firstRetryMs }: ShareOptions,
    { builds, changes, texts }: BranchShareParts,
  ) {
    this.#address = address;
    this.#builds = builds;
    this.#changes = changes;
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
  async #publish(branch: string, settings: ConfigFile): Promise<string> {
    const { config } = settings;
    const { name, server } = await openLiveBoard({ address: this.#address, config }, branch);

    try {
      const { storybooks } = this.#builds;
      const { id, uploadedCount } = await publishStories(server, { config, storybooks });
      const link = toBoardAddress(this.#address, name);

      process.stderr.write(`Published ${branch}, ${uploadedCount} new files: ${link}\n`);
      process.stderr.write('Your next save publishes again. Press Ctrl+C to stop.\n');

      await this.#changes.follow({
        board: name,
        branch,
        id,
        openBoard: async () => {
          await signIn(this.#address);

          const board = await openLiveBoard({ address: this.#address, config }, branch);

          return board.server;
        },
        settings,
      });

      return name;
    } finally {
      server.close();
    }
  }
}

// The builds stay for the next start, and for the comparison with an earlier version.
async function openBuilds(): Promise<Pick<BranchShareParts, 'builds' | 'changes'>> {
  const { folder } = await readConfigFile();
  const outputFolder = path.join(folder, SHARE_FOLDER);

  // A build is no source of the next one, also in a project whose Git does not ignore the packages.
  await mkdir(outputFolder, { recursive: true });
  await writeFile(path.join(outputFolder, '.gitignore'), '*\n');

  const needed = new Set<string>();

  const builds = new StorybookBuilds({
    listNeeded: (): ReadonlySet<string> => needed,
    outputFolder,
  });

  const changes = new SharedChanges({
    builds,
    needed,
    outputFolder,
    questionFolder: path.join(folder, CACHE_FOLDER),
    versions: await SharedVersions.open(outputFolder),
  });

  return { builds, changes };
}

// Publishes the branch now, and after each change, until somebody ends the command.
export async function startSharing(options: ShareOptions): Promise<void> {
  const repository = await findGitRepository();

  await findGitBranch();
  requirePersonId(await signIn(options.address));

  const { builds, changes } = await openBuilds();
  const untilEnd = new AbortController();

  await watchCommits(repository, changes.followCommit, untilEnd.signal);

  const { address, firstRetryMs } = options;

  const texts = options.takesTexts
    ? new SavedTexts({ address, builds, firstRetryMs, repository })
    : undefined;

  const share = new BranchShare(options, { builds, changes, texts });

  const [end] = await Promise.allSettled([
    followSources({
      builds,
      repository,
      restMs: options.restMs,
      run: async () => share.publishChanges(),
    }),
  ]);

  untilEnd.abort();
  texts?.close();
  await changes.stop();

  if (end.status === 'rejected') {
    throw end.reason;
  }

  process.kill(process.pid, end.value);
}
