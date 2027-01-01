import path from 'node:path';
import pMap from 'p-map';

import type { ConfigFile } from '#share/config-file.ts';
import type { StorybookApp, StorybookBuilds } from '#share/storybook-builds.ts';
import type { ChangeScope, LocalChanges } from '#src/change-scope.ts';

import { listStorybooks } from '#share/configured-storybooks.ts';

import type { BuildPair } from './build-comparison.ts';
import type { BoardMoments } from './moments.ts';
import type { UseStore } from './use-store.ts';

import { BuildComparison } from './build-comparison.ts';
import { findCommitRange } from './scope-commits.ts';

export interface RunOptions {
  readonly moments: BoardMoments;
  // Serves a build that is not the one on the board, and answers its path.
  readonly serveBuild: (prefix: string, folder: string) => string;
  readonly uses: UseStore;
}

// What a comparison needs from the board that runs.
export interface BoardAccess {
  readonly builds: StorybookBuilds;
}

interface RunInput {
  readonly access: BoardAccess;
  readonly scope: ChangeScope;
  readonly settings: ConfigFile;
  readonly signal: AbortSignal;
}

// A Storybook that one side does not have has nothing to compare.
function toPairs(
  apps: readonly StorybookApp[],
  befores: ReadonlyMap<string, string>,
  nows: ReadonlyMap<string, string>,
): readonly BuildPair[] {
  return apps.flatMap(({ prefix }) => {
    const before = befores.get(prefix);
    const now = nows.get(prefix);

    return before === undefined || now === undefined ? [] : [{ before, now, prefix }];
  });
}

export function isMoment(scope: ChangeScope): scope is 'question' | 'visit' {
  return scope === 'question' || scope === 'visit';
}

// One comparison of the board of this computer with an earlier moment.
export class ComparisonRun {
  readonly #input: RunInput;
  readonly #options: RunOptions;

  public constructor(options: RunOptions, input: RunInput) {
    this.#input = input;
    this.#options = options;
  }

  // Answers the builds that it needs.
  public async findPairs(): Promise<readonly BuildPair[]> {
    const { scope, settings } = this.#input;
    const apps = listStorybooks(settings);

    if (isMoment(scope)) {
      const time = await this.#options.moments.findTime(scope);
      const shown = this.#listShownBuilds();

      const before = new Map(
        [...shown.keys()].flatMap((prefix) => {
          const build = time === null ? undefined : this.#options.moments.findBuild(prefix, time);

          return build === undefined ? [] : [[prefix, build] as const];
        }),
      );

      return toPairs(apps, before, shown);
    }

    const { config, folder } = settings;
    const range = await findCommitRange(scope, folder, config.defaultBranch);

    if (range === null) {
      throw new Error('Git has no such commit.');
    }

    const before = await this.#buildCommit(apps, range.before);

    const now =
      range.now === null ? this.#listShownBuilds() : await this.#buildCommit(apps, range.now);

    return toPairs(apps, before, now);
  }

  // It takes what the pages used until now, so a second call can know more.
  public async compare(
    pairs: readonly BuildPair[],
  ): Promise<Pick<LocalChanges, 'changedIds' | 'storybooks' | 'uncheckedIds'>> {
    const { serveBuild, uses } = this.#options;
    const comparison = new BuildComparison((prefix) => uses.read(prefix));

    const changes = await pMap(
      pairs.filter(({ before, now }) => before !== now),
      async (pair) => {
        const { changedIds, uncheckedIds } = await comparison.compare(pair);
        const [before, now] = [pair.before, pair.now].map((folder) => path.basename(folder));

        const [changed, unchecked] = [changedIds, uncheckedIds].map((ids) =>
          [...ids].filter((id) => !uses.isSame(id, before ?? '', now ?? '')),
        );

        return { changedIds: changed ?? [], uncheckedIds: unchecked ?? [] };
      },
      { concurrency: 1 },
    );

    return {
      changedIds: changes.flatMap(({ changedIds }) => changedIds),
      storybooks: pairs.map(({ before, prefix }) => ({ path: serveBuild(prefix, before), prefix })),
      uncheckedIds: changes.flatMap(({ uncheckedIds }) => uncheckedIds),
    };
  }

  async #buildCommit(
    apps: readonly StorybookApp[],
    commit: string,
  ): Promise<ReadonlyMap<string, string>> {
    const { access, settings, signal } = this.#input;
    const install = settings.config.texts?.install ?? [];

    return access.builds.buildCommit(apps, { commit, install, signal });
  }

  #listShownBuilds(): ReadonlyMap<string, string> {
    return new Map(
      this.#input.access.builds.storybooks.map(({ folder, prefix }) => [prefix, folder]),
    );
  }
}
