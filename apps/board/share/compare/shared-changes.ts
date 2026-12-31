import type { BoardClient } from '#share/board-client.ts';
import type { ConfigFile } from '#share/config-file.ts';
import type { StorybookBuilds } from '#share/storybook-builds.ts';

import { readGitBranch } from '#share/git-branch.ts';
import { findGitCommit } from '#share/git-commit.ts';

import type { SharedVersions } from './shared-versions.ts';

import { SharedComparison } from './shared-comparison.ts';

export interface SharedChangesOptions {
  readonly builds: StorybookBuilds;
  // The builds that a clean-up leaves alone. The comparison fills it.
  readonly needed: Set<string>;
  // Holds the builds, the records and the pictures.
  readonly outputFolder: string;
  // The cache folder of Soba in the project, which gets the time of each question.
  readonly questionFolder: string;
  readonly versions: SharedVersions;
}

export interface PublishedBranch {
  readonly board: string;
  readonly branch: string;
  readonly id: string;
  // Opens the board with a new sign-in, because a comparison can take longer than one lasts.
  readonly openBoard: () => Promise<BoardClient>;
  readonly settings: ConfigFile;
}

// Tells the board of a branch since when each of its pages is different. It works after the publish, so nobody waits
// for it, and a newer version stops it.
export class SharedChanges {
  #commit: string | undefined;
  #lastCheck: Promise<void> = Promise.resolve();
  #lastRun: Promise<void> = Promise.resolve();
  readonly #options: SharedChangesOptions;
  #published: PublishedBranch | null = null;
  #stopped = new AbortController();
  #toldProblem = '';

  public constructor(options: SharedChangesOptions) {
    this.#options = options;
  }

  public async follow(published: PublishedBranch): Promise<void> {
    const { board, id } = published;
    const { builds, versions } = this.#options;

    await versions.save({
      board,
      builds: Object.fromEntries(builds.storybooks.map(({ folder, prefix }) => [prefix, folder])),
      id,
      looks: versions.findVersion(board, id)?.looks ?? null,
      publishedAt: Date.now(),
    });

    this.#published = published;
    this.#commit = await findGitCommit();
    this.#restart(published);
  }

  // A commit of the same files gives no new version, and other changes.
  public readonly followCommit = (): void => {
    this.#lastCheck = this.#checkCommit();
  };

  // Answers once the browser of the comparison is gone.
  public async stop(): Promise<void> {
    await this.#lastCheck;
    this.#stopped.abort();
    await this.#lastRun;
  }

  async #checkCommit(): Promise<void> {
    const commit = await findGitCommit();

    if (this.#published !== null && commit !== this.#commit) {
      this.#commit = commit;
      this.#restart(this.#published);
    }
  }

  #restart(published: PublishedBranch): void {
    this.#stopped.abort();
    this.#stopped = new AbortController();
    this.#lastRun = this.#compare(published, this.#stopped.signal);
  }

  async #compare(published: PublishedBranch, signal: AbortSignal): Promise<void> {
    // Two browsers at once would slow each other down.
    await this.#lastRun;

    // The commits of another branch say nothing about this board.
    if (signal.aborted || (await readGitBranch()) !== published.branch) {
      return;
    }

    // A board without its changes still shows the pages, so a failure ends no command.
    const comparison = new SharedComparison(this.#options, published, {
      onProblem: (problem): void => {
        if (!signal.aborted && problem !== this.#toldProblem) {
          this.#toldProblem = problem;
          process.stderr.write(`The board does not show all changes. ${problem}\n`);
        }
      },
      signal,
    });

    await comparison.run();
  }
}
