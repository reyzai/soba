import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { SeenPage } from '#server/page-uses.ts';
import type { ConfigFile } from '#share/config-file.ts';
import type { ShownBuild } from '#share/storybook-builds.ts';
import type { ChangeScope, LocalChanges } from '#src/change-scope.ts';

import { CHANGE_SCOPE } from '#src/change-scope.ts';

import type { BuildPair } from './build-comparison.ts';
import type { BoardAccess, RunOptions } from './comparison-run.ts';

import { ComparisonRun, isMoment } from './comparison-run.ts';
import { findCommitRange } from './scope-commits.ts';

interface ChangeOptions extends RunOptions {
  readonly findBuild: (name: string) => string | undefined;
  // Whether somebody has the board open.
  readonly hasBoard: () => boolean;
  readonly onStep: (scope: ChangeScope) => void;
  readonly readSettings: () => Promise<ConfigFile>;
}

interface FoundRun {
  readonly pairs: readonly BuildPair[];
  readonly run: ComparisonRun;
  readonly scope: ChangeScope;
}

// The pages of one look at the board come one after the other, and one comparison is enough for them.
const REFRESH_DELAY_MS = 5000;

const NO_CHANGES: LocalChanges = {
  changedIds: [],
  isDone: false,
  problem: null,
  storybooks: [],
  uncheckedIds: [],
};

// Finds what changed on the board of this computer. It compares for one scope at a time, the last one that
// somebody asked for.
export class ChangedStates {
  #access: BoardAccess | null = null;
  #changes = NO_CHANGES;
  #lastRun: Promise<void> = Promise.resolve();
  readonly #options: ChangeOptions;
  #refreshTimer: NodeJS.Timeout | undefined;
  #run: FoundRun | null = null;
  #scope: ChangeScope | null = null;
  #stopped = new AbortController();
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

  // A page that somebody looks at tells which code it runs, so the answer can change.
  public async addPages(pages: readonly SeenPage[]): Promise<void> {
    const known = await Promise.all(pages.map(async (page) => this.#findPageBuild(page)));
    const isNew = this.#options.uses.addPages(known.flat());

    if (isNew) {
      this.#refreshTimer ??= setTimeout(() => {
        this.#refreshTimer = undefined;
        this.#lastRun = this.#refresh(this.#lastRun, this.#stopped.signal);
      }, REFRESH_DELAY_MS);
    }
  }

  // Answers once the comparison ended.
  public async stop(): Promise<void> {
    clearTimeout(this.#refreshTimer);
    this.#stopped.abort();
    await this.#lastRun;
    await this.#options.uses.close();
  }

  #restart(): void {
    this.#stopped.abort();

    if (this.#scope !== null && this.#access !== null) {
      this.#stopped = new AbortController();
      this.#changes = NO_CHANGES;
      this.#lastRun = this.#compare(this.#scope, this.#access, this.#stopped.signal);
    }
  }

  // A page can tell its use after the next build took its address. The names of its scripts say so.
  async #findPageBuild(page: SeenPage): Promise<readonly SeenPage[]> {
    const folder = this.#options.findBuild(page.build);

    if (folder === undefined || page.scripts.length === 0) {
      return [];
    }

    const html = await readFile(path.join(folder, 'iframe.html'), 'utf-8').catch(() => '');
    const isOfBuild = page.scripts.every((script) => html.includes(`"${script}"`));

    return isOfBuild ? [{ ...page, build: path.basename(folder) }] : [];
  }

  // Keeps the answer on the board until the next one is there.
  async #refresh(previous: Promise<void>, signal: AbortSignal): Promise<void> {
    await previous;

    if (signal.aborted || this.#run === null) {
      return;
    }

    const { pairs, run, scope } = this.#run;

    try {
      const changes = await run.compare(pairs);

      signal.throwIfAborted();
      this.#changes = { ...this.#changes, ...changes };
      this.#options.onStep(scope);
    } catch {
      // A clean-up took a build away, or another comparison began. The answer from before stays.
    }
  }

  async #compare(scope: ChangeScope, access: BoardAccess, signal: AbortSignal): Promise<void> {
    const saveStep = (change: Partial<LocalChanges>): void => {
      if (signal.aborted) {
        return;
      }

      this.#changes = { ...this.#changes, ...change };

      if (this.#changes.isDone) {
        this.#options.onStep(scope);
      }
    };

    // Two builds at once would slow each other down.
    await this.#lastRun;

    try {
      const settings = await this.#options.readSettings();
      const run = new ComparisonRun(this.#options, { access, scope, settings, signal });
      const pairs = await run.findPairs();

      this.#usedFolders = pairs.flatMap(({ before, now }) => [before, now]);
      this.#run = { pairs, run, scope };
      saveStep({ ...(await run.compare(pairs)), isDone: true });
    } catch (error) {
      saveStep({ isDone: true, problem: error instanceof Error ? error.message : String(error) });
    }
  }
}
