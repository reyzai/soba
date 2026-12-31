import type { Config } from '@soba/config';

import { toPagesOrigin } from '@soba/bridge/origins';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import pMap from 'p-map';

import type { ComparedBuild } from './compared-build.ts';
import type { DrawnPage } from './drawn-page.ts';
import type { ComparisonProgress } from './state-comparison.ts';

import { readComparedBuild } from './compared-build.ts';
import { PageDrawer } from './page-drawer.ts';
import { PictureStore } from './picture-store.ts';
import { StateComparison } from './state-comparison.ts';
import { RecordStore } from './state-records.ts';

const RECORDS_FOLDER = 'records';
const PICTURES_FOLDER = 'pictures';

interface BuildComparisonOptions {
  // Of the server that serves the builds.
  readonly address: string;
  readonly config: Config;
  // Holds the builds and the records.
  readonly outputFolder: string;
  // Serves a build, and answers its path.
  readonly serveBuild: (prefix: string, folder: string) => string;
  readonly signal: AbortSignal;
}

// Two builds of one Storybook.
export interface BuildPair {
  readonly before: string;
  readonly now: string;
  readonly prefix: string;
}

function addUp(parts: readonly ComparisonProgress[]): ComparisonProgress {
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

// Finds the states that look different in two builds of each Storybook, with the pages in a browser.
export class BuildComparison {
  readonly #options: BuildComparisonOptions;
  readonly #pictures = new Map<string, PictureStore>();

  public constructor(options: BuildComparisonOptions) {
    this.#options = options;
  }

  // The IDs in the progress are the ones of the board.
  public async compare(
    pairs: readonly BuildPair[],
    onProgress: (progress: ComparisonProgress) => void,
  ): Promise<ComparisonProgress> {
    const counts = new Map<string, ComparisonProgress>();

    await using drawer = await this.#openDrawer();

    await pMap(
      pairs,
      async (pair) =>
        this.#comparePair(pair, drawer, (count) => {
          counts.set(pair.prefix, count);
          onProgress(addUp([...counts.values()]));
        }),
      { concurrency: 1, signal: this.#options.signal },
    );

    return addUp([...counts.values()]);
  }

  #openPictures(prefix: string): PictureStore {
    const known = this.#pictures.get(prefix);

    if (known !== undefined) {
      return known;
    }

    const pictures = new PictureStore(
      path.join(this.#options.outputFolder, PICTURES_FOLDER, prefix),
    );

    this.#pictures.set(prefix, pictures);

    return pictures;
  }

  async #openDrawer(): Promise<PageDrawer> {
    const [{ height, width }] = this.#options.config.viewports;

    return PageDrawer.open({ boardAddress: this.#options.address, height, width });
  }

  async #comparePair(
    { before, now, prefix }: BuildPair,
    drawer: PageDrawer,
    onProgress: (count: ComparisonProgress) => void,
  ): Promise<void> {
    const { config } = this.#options;
    const globals = `theme:light;locale:${config.locales[0]}`;

    const store = new RecordStore(
      path.join(this.#options.outputFolder, RECORDS_FOLDER, prefix),
      drawer.name,
    );

    const pictures = this.#openPictures(prefix);

    const [builds, known] = await Promise.all([
      Promise.all([readComparedBuild(before), readComparedBuild(now)]),
      findKnownBuild(store, path.dirname(now), new Set([before, now])),
    ]);

    const comparison = new StateComparison({
      draw: async ({ folder }, id): Promise<DrawnPage | null> => {
        const pages = `${toPagesOrigin(this.#options.address)}${this.#options.serveBuild(prefix, folder)}`;

        return drawer.draw(
          `${pages}/iframe.html?viewMode=story&id=${encodeURIComponent(id)}&globals=${globals}`,
        );
      },
      onProgress: ({ changedIds, ...count }): void => {
        onProgress({ ...count, changedIds: changedIds.map((id) => `${prefix}/${id}`) });
      },
      pictures,
      signal: this.#options.signal,
      store,
    });

    await comparison.compare(...builds, known);
    await pictures.removeOthers(await store.listPictures());
  }
}
