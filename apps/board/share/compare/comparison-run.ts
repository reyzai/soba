import { toPagesOrigin } from '@soba/bridge/origins';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import pMap from 'p-map';

import type { ConfigFile } from '#share/config-file.ts';
import type { StorybookApp, StorybookBuilds } from '#share/storybook-builds.ts';
import type { ChangeScope, LocalChanges } from '#src/change-scope.ts';

import { listStorybooks } from '#share/configured-storybooks.ts';

import type { ComparedBuild } from './compared-build.ts';
import type { DrawnPage } from './drawn-page.ts';
import type { BoardMoments } from './moments.ts';
import type { ComparisonProgress } from './state-comparison.ts';

import { readComparedBuild } from './compared-build.ts';
import { PageDrawer } from './page-drawer.ts';
import { PictureStore } from './picture-store.ts';
import { findCommitRange } from './scope-commits.ts';
import { StateComparison } from './state-comparison.ts';
import { RecordStore } from './state-records.ts';

const RECORDS_FOLDER = 'records';
const PICTURES_FOLDER = 'pictures';

export interface RunOptions {
  readonly moments: BoardMoments;
  // Holds the builds and the records.
  readonly outputFolder: string;
  // Serves a build that is not the one on the board, and answers its path.
  readonly serveBuild: (prefix: string, folder: string) => string;
}

// What a comparison needs from the board that runs.
export interface BoardAccess {
  readonly address: string;
  readonly builds: StorybookBuilds;
}

interface RunInput {
  readonly access: BoardAccess;
  readonly saveStep: (change: Partial<LocalChanges>) => void;
  readonly scope: ChangeScope;
  readonly settings: ConfigFile;
  readonly signal: AbortSignal;
}

// Two builds of one Storybook.
interface BuildPair {
  readonly before: string;
  readonly now: string;
  readonly prefix: string;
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

function addUp(
  parts: readonly ComparisonProgress[],
): Pick<LocalChanges, 'changedIds' | 'checkedCount' | 'stateCount'> {
  return {
    changedIds: parts.flatMap(({ changedIds }) => changedIds),
    checkedCount: parts.reduce((sum, { checkedCount }) => sum + checkedCount, 0),
    stateCount: parts.reduce((sum, { stateCount }) => sum + stateCount, 0),
  };
}

// The last build with records. It saves most pictures of a new build.
async function findKnownBuild(
  store: RecordStore,
  folder: string,
  compared: ReadonlySet<string>,
): Promise<ComparedBuild | undefined> {
  await store.removeOthers(new Set(await readdir(folder)));

  const builds = await store.listBuilds();
  const known = builds.find((build) => !compared.has(path.join(folder, build)));

  try {
    return known === undefined ? undefined : await readComparedBuild(path.join(folder, known));
  } catch {
    // Its bridge is from before the comparison, or a clean-up took it away.
    return undefined;
  }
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

  public async compare(pairs: readonly BuildPair[]): Promise<void> {
    const { saveStep, signal } = this.#input;
    const changedPairs = pairs.filter(({ before, now }) => before !== now);
    const counts = new Map<string, ComparisonProgress>();

    saveStep({
      storybooks: pairs.map(({ before, prefix }) => ({
        path: this.#options.serveBuild(prefix, before),
        prefix,
      })),
    });

    if (changedPairs.length === 0) {
      return;
    }

    await using drawer = await this.#openDrawer();

    await pMap(
      changedPairs,
      async (pair) =>
        this.#comparePair(pair, drawer, (count) => {
          counts.set(pair.prefix, count);
          saveStep(addUp([...counts.values()]));
        }),
      { concurrency: 1, signal },
    );
  }

  async #openDrawer(): Promise<PageDrawer> {
    const [{ height, width }] = this.#input.settings.config.viewports;

    return PageDrawer.open({ boardAddress: this.#input.access.address, height, width });
  }

  async #comparePair(
    { before, now, prefix }: BuildPair,
    drawer: PageDrawer,
    onProgress: (count: ComparisonProgress) => void,
  ): Promise<void> {
    const { config } = this.#input.settings;
    const globals = `theme:light;locale:${config.locales[0]}`;

    const store = new RecordStore(
      path.join(this.#options.outputFolder, RECORDS_FOLDER, prefix),
      drawer.name,
    );

    const pictures = new PictureStore(
      path.join(this.#options.outputFolder, PICTURES_FOLDER, prefix),
    );

    const [builds, known] = await Promise.all([
      Promise.all([readComparedBuild(before), readComparedBuild(now)]),
      findKnownBuild(store, path.dirname(now), new Set([before, now])),
    ]);

    const comparison = new StateComparison({
      draw: async ({ folder }, id): Promise<DrawnPage | null> => {
        const pages = `${toPagesOrigin(this.#input.access.address)}${this.#options.serveBuild(prefix, folder)}`;

        return drawer.draw(
          `${pages}/iframe.html?viewMode=story&id=${encodeURIComponent(id)}&globals=${globals}`,
        );
      },
      onProgress: ({ changedIds, ...count }): void => {
        onProgress({ ...count, changedIds: changedIds.map((id) => `${prefix}/${id}`) });
      },
      pictures,
      signal: this.#input.signal,
      store,
    });

    await comparison.compare(...builds, known);
    await pictures.removeOthers(await store.listPictures());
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
