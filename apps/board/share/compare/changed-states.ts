import type { ConfigFile } from '#share/config-file.ts';
import type { ShownBuild } from '#share/storybook-builds.ts';
import type { ChangeScope, LocalChanges } from '#src/change-scope.ts';

import { CHANGE_SCOPE } from '#src/change-scope.ts';

import type { BoardAccess, RunOptions } from './comparison-run.ts';

import { ComparisonRun, isMoment } from './comparison-run.ts';
import { findCommitRange } from './scope-commits.ts';

// The steps go to the board at most this often.
const STEP_INTERVAL_MS = 500;

interface ChangeOptions extends RunOptions {
  // Whether somebody has the board open.
  readonly hasBoard: () => boolean;
  readonly onStep: (scope: ChangeScope) => void;
  readonly readSettings: () => Promise<ConfigFile>;
}

const NO_CHANGES: LocalChanges = {
  changedIds: [],
  checkedCount: 0,
  isDone: false,
  problem: null,
  stateCount: 0,
  storybooks: [],
};

// Finds what changed on the board of this computer. It compares for one scope at a time, the last one that
// somebody asked for.
export class ChangedStates {
  #access: BoardAccess | null = null;
  #changes = NO_CHANGES;
  #lastRun: Promise<void> = Promise.resolve();
  readonly #options: ChangeOptions;
  #scope: ChangeScope | null = null;
  #stopped = new AbortController();
  #toldAt = 0;
  #usedFolders: readonly string[] = [];

  public constructor(options: ChangeOptions) {
    this.#options = options;
  }

  // The board has its address only after its start.
  public setAccess(access: BoardAccess): void {
    this.#access = access;
  }

  // The builds that a clean-up leaves alone.
  public async listNeeded(): Promise<ReadonlySet<string>> {
    return new Set([...this.#usedFolders, ...(await this.#options.moments.listNeeded())]);
  }

  // The scopes that have a start.
  public async listScopes(): Promise<readonly ChangeScope[]> {
    const { config, folder } = await this.#options.readSettings();

    const findings = await Promise.all(
      CHANGE_SCOPE.options.map(async (scope) => {
        const start = isMoment(scope)
          ? await this.#options.moments.findTime(scope)
          : await findCommitRange(scope, folder, config.defaultBranch);

        return start === null ? [] : [scope];
      }),
    );

    return findings.flat();
  }

  // The first question about a scope starts its comparison. The steps then tell when there is more to read.
  public read(scope: ChangeScope): LocalChanges {
    if (scope !== this.#scope) {
      this.#scope = scope;
      this.#restart();
    }

    return this.#changes;
  }

  public addBuild({ folder, isOutdated, prefix }: ShownBuild): void {
    if (isOutdated) {
      return;
    }

    this.#options.moments.addBuild(prefix, folder);

    // Nobody waits for the answer without an open board. The next question then starts again.
    if (!this.#options.hasBoard()) {
      this.#scope = null;
    }

    this.#restart();
  }

  // Answers once the browser of the comparison is gone.
  public async stop(): Promise<void> {
    this.#stopped.abort();
    await this.#lastRun;
  }

  #restart(): void {
    this.#stopped.abort();

    if (this.#scope !== null && this.#access !== null) {
      this.#stopped = new AbortController();
      this.#changes = NO_CHANGES;
      this.#lastRun = this.#compare(this.#scope, this.#access, this.#stopped.signal);
    }
  }

  async #compare(scope: ChangeScope, access: BoardAccess, signal: AbortSignal): Promise<void> {
    const saveStep = (change: Partial<LocalChanges>): void => {
      if (signal.aborted) {
        return;
      }

      this.#changes = { ...this.#changes, ...change };

      if (this.#changes.isDone || Date.now() - this.#toldAt >= STEP_INTERVAL_MS) {
        this.#toldAt = Date.now();
        this.#options.onStep(scope);
      }
    };

    // Two browsers at once would slow each other down.
    await this.#lastRun;

    try {
      const settings = await this.#options.readSettings();
      const run = new ComparisonRun(this.#options, { access, saveStep, scope, settings, signal });
      const pairs = await run.findPairs();

      this.#usedFolders = pairs.flatMap(({ before, now }) => [before, now]);
      await run.compare(pairs);
      saveStep({ isDone: true });
    } catch (error) {
      saveStep({ isDone: true, problem: error instanceof Error ? error.message : String(error) });
    }
  }
}
