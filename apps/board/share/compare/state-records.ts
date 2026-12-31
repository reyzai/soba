import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

import type { PageUse } from '#share/page-code.ts';

// What Soba knows about a state in one build.
export interface StateRecord extends Omit<PageUse, 'storyFile'> {
  // The hash of each picture that this code gave. A page with a clock gives more than one.
  readonly pictures: readonly string[];
}

const FILE_END = '.json';
const PLACES = z.array(z.number());

const PLACED_RECORD = z.object({
  classes: PLACES,
  functions: PLACES,
  pictures: z.array(z.string()),
});

// A name stands in the records of hundreds of states, so the file has it once.
const RECORDS = z.object({
  drawer: z.string(),
  names: z.array(z.string()),
  states: z.record(z.string(), PLACED_RECORD),
});

type StateRecords = ReadonlyMap<string, StateRecord>;

function parseRecords(content: string, drawer: string): StateRecords {
  const { drawer: writer, names, states } = RECORDS.parse(JSON.parse(content));

  function toNames(places: readonly number[]): string[] {
    return places.map((place) => names[place] ?? '');
  }

  return new Map(
    writer === drawer
      ? Object.entries(states).map(([id, { classes, functions, pictures }]) => [
          id,
          { classes: toNames(classes), functions: toNames(functions), pictures },
        ])
      : [],
  );
}

function formatRecords(records: StateRecords, drawer: string): string {
  const places = new Map<string, number>();

  function toPlaces(names: readonly string[]): number[] {
    return names.map((name) => {
      const place = places.get(name) ?? places.size;

      places.set(name, place);

      return place;
    });
  }

  const states = Object.fromEntries(
    [...records].map(([id, { classes, functions, pictures }]) => [
      id,
      { classes: toPlaces(classes), functions: toPlaces(functions), pictures: [...pictures] },
    ]),
  );

  return JSON.stringify({
    drawer,
    names: [...places.keys()],
    states,
  } satisfies z.infer<typeof RECORDS>);
}

// The records of the builds of one Storybook, in a folder that stays for the next start.
export class RecordStore {
  readonly #drawer: string;
  readonly #folder: string;

  // Records of another drawer, such as a newer Chrome, say nothing about the pictures of this one.
  public constructor(folder: string, drawer: string) {
    this.#drawer = drawer;
    this.#folder = folder;
  }

  public async read(build: string): Promise<StateRecords> {
    try {
      return parseRecords(await readFile(this.#toFile(build), 'utf-8'), this.#drawer);
    } catch {
      return new Map();
    }
  }

  public async save(build: string, records: StateRecords): Promise<void> {
    const file = this.#toFile(build);
    // Two saves can run at once, so each one writes a file of its own.
    const unfinished = `${file}.${randomUUID()}`;

    await mkdir(this.#folder, { recursive: true });
    await writeFile(unfinished, formatRecords(records, this.#drawer));
    await rename(unfinished, file);
  }

  // The builds with records, the newest one first.
  public async listBuilds(): Promise<readonly string[]> {
    const names = await readdir(this.#folder).catch(() => []);

    const files = await Promise.all(
      names.map(async (name) => {
        const { mtimeMs } = await stat(path.join(this.#folder, name));

        return { build: path.basename(name, FILE_END), mtimeMs };
      }),
    );

    return files.toSorted((one, other) => other.mtimeMs - one.mtimeMs).map(({ build }) => build);
  }

  // The hashes of the pictures that the builds still need.
  public async listPictures(): Promise<ReadonlySet<string>> {
    const builds = await this.listBuilds();
    const records = await Promise.all(builds.map(async (build) => this.read(build)));

    return new Set(
      records.flatMap((states) => [...states.values()].flatMap(({ pictures }) => pictures)),
    );
  }

  // Forgets each build that is gone.
  public async removeOthers(builds: ReadonlySet<string>): Promise<void> {
    const names = await readdir(this.#folder).catch(() => []);
    const old = names.filter((name) => !builds.has(path.basename(name, FILE_END)));

    await Promise.all(old.map(async (name) => rm(path.join(this.#folder, name), { force: true })));
  }

  #toFile(build: string): string {
    return path.join(this.#folder, `${build}${FILE_END}`);
  }
}
