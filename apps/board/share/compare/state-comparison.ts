import pMap from 'p-map';

import { canChange } from '#share/page-code.ts';

import type { ComparedBuild } from './compared-build.ts';
import type { DrawnPage } from './drawn-page.ts';
import type { PictureStore } from './picture-store.ts';
import type { RecordStore, StateRecord } from './state-records.ts';

const PAGES_AT_ONCE = 4;

// A page that gives no picture has this one, so two of them are equal.
const NO_PICTURE = 'none';

// The records go to the disk after this many pages, so a stop in the middle loses little.
const PAGES_PER_SAVE = 50;

export interface ComparisonProgress {
  readonly changedIds: readonly string[];
  readonly checkedCount: number;
  readonly stateCount: number;
}

interface ComparisonOptions {
  readonly draw: (build: ComparedBuild, storyId: string) => Promise<DrawnPage | null>;
  readonly onProgress: (progress: ComparisonProgress) => void;
  readonly pictures: PictureStore;
  readonly signal: AbortSignal;
  readonly store: RecordStore;
}

type Records = Map<string, StateRecord>;

interface Side {
  readonly build: ComparedBuild;
  readonly records: Records;
}

// Finds the states of one Storybook that look different in two builds.
export class StateComparison {
  readonly #options: ComparisonOptions;
  #unsavedCount = 0;

  public constructor(options: ComparisonOptions) {
    this.#options = options;
  }

  // `known` is any other build. A state that has the same code there needs no new picture.
  public async compare(
    before: ComparedBuild,
    now: ComparedBuild,
    known?: ComparedBuild,
  ): Promise<ComparisonProgress> {
    const sides = await Promise.all([this.#openSide(before), this.#openSide(now)]);
    const knownSide = known === undefined ? undefined : await this.#openSide(known);
    const ids = [...now.storyFiles.keys()].filter((id) => before.storyFiles.has(id));
    const changedIds: string[] = [];
    let checkedCount = 0;

    // The states with a record of one side need the least work, so their answers come first.
    const [recorded = [], others = []] = [true, false].map((isRecorded) =>
      ids.filter((id) => sides.some(({ records }) => records.has(id)) === isRecorded),
    );

    await pMap(
      [...recorded, ...others],
      async (id) => {
        const isChanged = await this.#isChanged(id, sides, knownSide);

        checkedCount += 1;

        if (isChanged) {
          changedIds.push(id);
        }

        if (this.#unsavedCount >= PAGES_PER_SAVE) {
          this.#unsavedCount = 0;
          await this.#save(sides);
        }

        this.#options.onProgress({
          changedIds: [...changedIds],
          checkedCount,
          stateCount: ids.length,
        });
      },
      { concurrency: PAGES_AT_ONCE, signal: this.#options.signal },
    );

    await this.#save(sides);

    return { changedIds, checkedCount, stateCount: ids.length };
  }

  async #openSide(build: ComparedBuild): Promise<Side> {
    return { build, records: new Map(await this.#options.store.read(build.name)) };
  }

  async #save(sides: readonly Side[]): Promise<void> {
    await Promise.all(
      sides.map(async ({ build, records }) => this.#options.store.save(build.name, records)),
    );
  }

  async #isChanged(
    id: string,
    [before, now]: readonly [Side, Side],
    known: Side | undefined,
  ): Promise<boolean> {
    if (!before.records.has(id) && !now.records.has(id)) {
      await this.#record(id, now, known);
    }

    const [first, last] = await Promise.all([
      this.#record(id, before, now),
      this.#record(id, now, before),
    ]);

    if (await this.#hasSamePicture(first, last)) {
      return false;
    }

    // A page with a clock differs from itself, and any page can do so once in a while. A second picture of both sides
    // tells that from a change.
    const [again, lastAgain] = await Promise.all([
      this.#drawAgain(id, before),
      this.#drawAgain(id, now),
    ]);

    return !(await this.#hasSamePicture(again, lastAgain));
  }

  // Whether one picture of a page looks like one of the other page.
  async #hasSamePicture(one: StateRecord, other: StateRecord): Promise<boolean> {
    // Most pages have an equal picture, which needs no look at the pixels.
    if (!new Set(one.pictures).isDisjointFrom(new Set(other.pictures))) {
      return true;
    }

    const looks = await Promise.all(
      one.pictures.flatMap((picture) =>
        other.pictures.map(async (last) => this.#options.pictures.isSame(picture, last)),
      ),
    );

    return looks.includes(true);
  }

  // Takes the record of the other side when no code of the page differs, and draws the page if not.
  async #record(id: string, side: Side, other: Side | undefined): Promise<StateRecord> {
    const saved = side.records.get(id);

    if (saved !== undefined) {
      return saved;
    }

    const copied = other === undefined ? undefined : this.#findSameRecord(id, side, other);
    const record = copied ?? (await this.#draw(id, side));

    side.records.set(id, record);

    return record;
  }

  #findSameRecord(id: string, side: Side, other: Side): StateRecord | undefined {
    const record = other.records.get(id);
    const storyFile = side.build.storyFiles.get(id) ?? '';

    return record === undefined ||
      other.build.code === null ||
      side.build.code === null ||
      other.build.storyFiles.get(id) !== storyFile ||
      canChange({ ...record, storyFile }, other.build.code, side.build.code)
      ? undefined
      : record;
  }

  async #draw(id: string, { build }: Side): Promise<StateRecord> {
    const page = await this.#options.draw(build, id);

    this.#unsavedCount += 1;

    const picture = page === null ? NO_PICTURE : await this.#options.pictures.save(page.picture);

    return {
      classes: page?.classes ?? [],
      functions: build.code?.listFunctionNames(page?.functions ?? []) ?? [],
      pictures: [picture],
    };
  }

  async #drawAgain(id: string, side: Side): Promise<StateRecord> {
    const saved = side.records.get(id);

    if (saved !== undefined && saved.pictures.length > 1) {
      return saved;
    }

    const { pictures, ...use } = await this.#draw(id, side);
    const record = { ...use, pictures: [...(saved?.pictures ?? []), ...pictures] };

    side.records.set(id, record);

    return record;
  }
}
