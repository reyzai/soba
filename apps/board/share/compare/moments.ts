import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

// The hook of the plugin gives this file a new time with each question to the agent.
const QUESTION_FILE = 'question';
const MOMENTS_FILE = 'moments.json';

// A person who comes back earlier goes on with the same visit.
const LONGEST_PAUSE_MS = 600_000;

// More than a day of work has.
const MAX_BUILDS = 200;

const SHOWN_BUILD = z.object({ folder: z.string(), prefix: z.string(), shownAt: z.number() });

const MOMENTS = z.object({
  // The builds in the order in which the board showed them.
  builds: z.array(SHOWN_BUILD),
  // When the person stopped to look at the board, and when they did so before this visit.
  lookedAt: z.number().nullable(),
  visitedAt: z.number().nullable(),
});

type Moments = z.infer<typeof MOMENTS>;

const NO_MOMENTS: Moments = { builds: [], lookedAt: null, visitedAt: null };

async function readMoments(file: string): Promise<Moments> {
  try {
    return MOMENTS.parse(JSON.parse(await readFile(file, 'utf-8')));
  } catch {
    return NO_MOMENTS;
  }
}

// Remembers which build the board showed when, also after its next start.
export class BoardMoments {
  readonly #folder: string;
  #moments: Moments;
  #saved: Promise<void> = Promise.resolve();

  private constructor(folder: string, moments: Moments) {
    this.#folder = folder;
    this.#moments = moments;
  }

  // Takes the folder of the builds.
  public static async open(folder: string): Promise<BoardMoments> {
    return new BoardMoments(folder, await readMoments(path.join(folder, MOMENTS_FILE)));
  }

  public addBuild(prefix: string, folder: string): void {
    const build = { folder: path.basename(folder), prefix, shownAt: Date.now() };

    this.#update({ builds: [...this.#moments.builds, build].slice(-MAX_BUILDS) });
  }

  public startVisit(): void {
    const { lookedAt } = this.#moments;

    if (lookedAt !== null && Date.now() - lookedAt >= LONGEST_PAUSE_MS) {
      this.#update({ visitedAt: lookedAt });
    }
  }

  public endVisit(): void {
    this.#update({ lookedAt: Date.now() });
  }

  public async findTime(scope: 'question' | 'visit'): Promise<number | null> {
    if (scope === 'visit') {
      return this.#moments.visitedAt;
    }

    try {
      const { mtimeMs } = await stat(path.join(this.#folder, QUESTION_FILE));

      return mtimeMs;
    } catch {
      return null;
    }
  }

  // The folder of the build that the board showed at that time.
  public findBuild(prefix: string, time: number): string | undefined {
    const build = this.#moments.builds.findLast(
      (shown) => shown.prefix === prefix && shown.shownAt <= time,
    );

    return build === undefined ? undefined : path.join(this.#folder, prefix, build.folder);
  }

  // The builds that the next comparisons can ask for.
  public async listNeeded(): Promise<readonly string[]> {
    const times = [
      await this.findTime('question'),
      this.#moments.visitedAt,
      this.#moments.lookedAt,
    ].filter((time) => time !== null);

    const prefixes = new Set(this.#moments.builds.map(({ prefix }) => prefix));

    return times.flatMap((time) =>
      [...prefixes].flatMap((prefix) => this.findBuild(prefix, time) ?? []),
    );
  }

  #update(change: Partial<Moments>): void {
    this.#moments = { ...this.#moments, ...change };
    this.#saved = this.#saveNext(this.#saved);
  }

  async #saveNext(last: Promise<void>): Promise<void> {
    await last;

    try {
      await this.#save();
    } catch {
      // Without its file, the board forgets its moments at the end.
    }
  }

  async #save(): Promise<void> {
    const file = path.join(this.#folder, MOMENTS_FILE);

    await mkdir(this.#folder, { recursive: true });
    await writeFile(`${file}.new`, JSON.stringify(this.#moments));
    await rename(`${file}.new`, file);
  }
}
