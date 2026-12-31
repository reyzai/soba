import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

import { LOOKS } from '#server/version-changes.ts';

const VERSIONS_FILE = 'versions.json';

// More than a day of work has.
const MAX_VERSIONS = 60;

const SHARED_VERSION = z.object({
  board: z.string(),
  // The folder of the build of each Storybook, by its prefix.
  builds: z.record(z.string(), z.string()),
  id: z.string(),
  // Null until somebody compared the pages.
  looks: LOOKS.nullable(),
  // Null for a version that only stands for a commit.
  publishedAt: z.number().nullable(),
});

export type SharedVersion = z.infer<typeof SHARED_VERSION>;

const SHARED_VERSIONS = z.array(SHARED_VERSION);

async function readVersions(file: string): Promise<readonly SharedVersion[]> {
  try {
    return SHARED_VERSIONS.parse(JSON.parse(await readFile(file, 'utf-8')));
  } catch {
    return [];
  }
}

// The versions that this computer sent to the boards of the project, also after the next start of the command.
export class SharedVersions {
  readonly #file: string;
  #versions: readonly SharedVersion[];

  private constructor(file: string, versions: readonly SharedVersion[]) {
    this.#file = file;
    this.#versions = versions;
  }

  // Takes the folder of the builds.
  public static async open(folder: string): Promise<SharedVersions> {
    const file = path.join(folder, VERSIONS_FILE);

    return new SharedVersions(file, await readVersions(file));
  }

  public findVersion(board: string, id: string): SharedVersion | undefined {
    return this.#versions.find((version) => version.board === board && version.id === id);
  }

  // The version that the board showed at that time.
  public findShown(board: string, time: number): SharedVersion | undefined {
    return this.#listPublished(board).findLast(({ publishedAt }) => publishedAt <= time);
  }

  // The last version before this one whose pages somebody compared.
  public findCompared(board: string, id: string): SharedVersion | undefined {
    return this.#listPublished(board).findLast(
      (version) => version.id !== id && version.looks !== null,
    );
  }

  // The last one stands at the end.
  public async save(version: SharedVersion): Promise<void> {
    const others = this.#versions.filter(
      ({ board, id }) => board !== version.board || id !== version.id,
    );

    this.#versions = [...others, version].slice(-MAX_VERSIONS);

    await mkdir(path.dirname(this.#file), { recursive: true });
    await writeFile(`${this.#file}.new`, JSON.stringify(this.#versions));
    await rename(`${this.#file}.new`, this.#file);
  }

  #listPublished(board: string): (SharedVersion & { readonly publishedAt: number })[] {
    return this.#versions
      .flatMap((version) =>
        version.board === board && version.publishedAt !== null
          ? [{ ...version, publishedAt: version.publishedAt }]
          : [],
      )
      .toSorted((one, other) => one.publishedAt - other.publishedAt);
  }
}
