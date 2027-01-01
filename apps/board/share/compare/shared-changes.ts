import type { BoardClient } from '#share/board-client.ts';
import type { ConfigFile } from '#share/config-file.ts';
import type { StorybookBuilds } from '#share/storybook-builds.ts';

import { readGitBranch } from '#share/git-branch.ts';
import { findGitCommit } from '#share/git-commit.ts';

import type { SharedVersions } from './shared-versions.ts';

import { SharedComparison } from './shared-comparison.ts';
import { syncUses } from './sync-uses.ts';
import { UseStore } from './use-store.ts';

// A person who looks at the pages tells which code they run. That can take a mark away, and no build is needed for it.
const USE_CHECK_MS = 60_000;

export interface SharedChangesOptions {
  readonly builds: StorybookBuilds;
  // The builds that a clean-up leaves alone. The comparison fills it.
  readonly needed: Set<string>;
  // The cache folder of Soba in the project, which gets the time of each question.
  readonly questionFolder: string;
  readonly uses: UseStore;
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
// for it. A comparison that began runs to its end, and the newest version then follows. So the board gets an answer also
// while somebody saves all the time, and the versions between the two are left out.
export class SharedChanges {
  #board = '';
  #commit: string | undefined;
  #isWaiting = false;
  #lastCheck: Promise<void> = Promise.resolve();
  #lastRun: Promise<void> = Promise.resolve();
  readonly #options: SharedChangesOptions;
  #published: PublishedBranch | null = null;
  #stopped = new AbortController();
  #toldProblem = '';
  readonly #useTimer: NodeJS.Timeout;

  private constructor(options: SharedChangesOptions) {
    this.#options = options;

    this.#useTimer = setInterval(() => {
      this.#lastCheck = this.#checkUses(this.#lastCheck);
    }, USE_CHECK_MS);

    this.#useTimer.unref();
  }

  // The folder keeps what the pages used, for the next start.
  public static async open(
    outputFolder: string,
    options: Omit<SharedChangesOptions, 'uses'>,
  ): Promise<SharedChanges> {
    return new SharedChanges({ ...options, uses: await UseStore.open(outputFolder) });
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
    this.#compareNext(published);
  }

  // A commit of the same files gives no new version, and other changes.
  public readonly followCommit = (): void => {
    this.#lastCheck = this.#checkCommit();
  };

  // Answers once the comparison ended.
  public async stop(): Promise<void> {
    clearInterval(this.#useTimer);
    await this.#lastCheck;
    this.#stopped.abort();
    await this.#lastRun;
    await this.#options.uses.close();
  }

  async #checkCommit(): Promise<void> {
    const commit = await findGitCommit();

    if (this.#published !== null && commit !== this.#commit) {
      this.#commit = commit;
      this.#compareNext(this.#published);
    }
  }

  async #checkUses(previous: Promise<void>): Promise<void> {
    await previous;

    const published = this.#published;

    // A comparison that waits or runs takes the new ones too.
    if (published === null || this.#isWaiting) {
      return;
    }

    try {
      const server = await published.openBoard();

      try {
        if (await syncUses(server, published.board, this.#options.uses)) {
          this.#compareNext(published);
        }
      } finally {
        server.close();
      }
    } catch {
      // The next check asks again.
    }
  }

  #compareNext({ board }: PublishedBranch): void {
    // Nobody waits for the answer of a branch that the person left.
    if (board !== this.#board) {
      this.#board = board;
      this.#stopped.abort();
      this.#stopped = new AbortController();
      this.#isWaiting = false;
    }

    if (!this.#isWaiting) {
      this.#isWaiting = true;
      this.#lastRun = this.#compareLast(this.#lastRun, this.#stopped.signal);
    }
  }

  // Two builds at once would slow each other down.
  async #compareLast(previous: Promise<void>, signal: AbortSignal): Promise<void> {
    await previous;

    if (!signal.aborted && this.#published !== null) {
      this.#isWaiting = false;
      await this.#compare(this.#published, signal);
    }
  }

  async #compare(published: PublishedBranch, signal: AbortSignal): Promise<void> {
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
