import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

import type { PageUseList, SeenPage } from '#server/page-uses.ts';

import { STATE_USE } from '#server/page-uses.ts';

import type { PageUses } from './build-comparison.ts';

const USES_FILE = 'page-uses.json';

// The newest looks of each page, in all its sizes and themes.
const MAX_PRINTS = 40;

const PRINT = z.object({ build: z.string(), print: z.string(), view: z.string() });

const SAVED_PAGE = STATE_USE.extend({ prints: z.array(PRINT) });

type SavedPage = z.infer<typeof SAVED_PAGE>;

const SAVED_USES = z.object({
  // Where the last answer of each board ended.
  lasts: z.record(z.string(), z.number()),
  pages: z.record(z.string(), SAVED_PAGE),
});

type SavedUses = z.infer<typeof SAVED_USES>;

async function readUses(file: string): Promise<SavedUses> {
  try {
    return SAVED_USES.parse(JSON.parse(await readFile(file, 'utf-8')));
  } catch {
    return { lasts: {}, pages: {} };
  }
}

function hasSameNames(one: readonly string[], other: readonly string[]): boolean {
  return one.length === other.length && new Set(one).isSubsetOf(new Set(other));
}

// What the pages used while somebody looked at them, also after the next start of the command.
export class UseStore {
  readonly #file: string;
  readonly #lasts: Map<string, number>;
  readonly #pages: Map<string, SavedPage>;
  #saved: Promise<void> = Promise.resolve();

  private constructor(file: string, { lasts, pages }: SavedUses) {
    this.#file = file;
    this.#lasts = new Map(Object.entries(lasts));
    this.#pages = new Map(Object.entries(pages));
  }

  // Takes the folder of the builds.
  public static async open(folder: string): Promise<UseStore> {
    const file = path.join(folder, USES_FILE);

    return new UseStore(file, await readUses(file));
  }

  // By the ID of the story, for one Storybook.
  public read(prefix: string): PageUses {
    return new Map(
      [...this.#pages].flatMap(([id, { classes, functions }]) =>
        id.startsWith(`${prefix}/`)
          ? [
              [
                id.slice(prefix.length + 1),
                { classes: new Set(classes), functions: new Set(functions) },
              ] as const,
            ]
          : [],
      ),
    );
  }

  // Whether the page looked the same in both builds.
  public isSame(id: string, before: string, now: string): boolean {
    const prints = this.#pages.get(id)?.prints ?? [];

    return prints.some(
      (one) =>
        one.build === before &&
        prints.some(
          ({ build, print, view }) => build === now && print === one.print && view === one.view,
        ),
    );
  }

  // Answers whether one of the pages told something new.
  public addPages(pages: readonly SeenPage[]): boolean {
    const news = pages.filter((page) => this.#addPage(page));

    if (news.length > 0) {
      this.#saved = this.#saveNext(this.#saved);
    }

    return news.length > 0;
  }

  public readLastId(board: string): number {
    return this.#lasts.get(board) ?? 0;
  }

  public addList(board: string, { last, uses }: PageUseList): void {
    for (const { classes, functions, id } of uses) {
      this.#pages.set(id, { classes, functions, prints: this.#pages.get(id)?.prints ?? [] });
    }

    this.#lasts.set(board, last);
    this.#saved = this.#saveNext(this.#saved);
  }

  // Answers once the file has everything.
  public async close(): Promise<void> {
    await this.#saved;
  }

  #addPage({ build, classes, functions, id, print, view }: SeenPage): boolean {
    const page = this.#pages.get(id);
    const prints = page?.prints ?? [];

    const isNewPrint =
      print !== null &&
      !prints.some(
        (other) => other.build === build && other.print === print && other.view === view,
      );

    if (
      page !== undefined &&
      !isNewPrint &&
      hasSameNames(page.classes, classes) &&
      hasSameNames(page.functions, functions)
    ) {
      return false;
    }

    this.#pages.set(id, {
      classes,
      functions,
      prints: isNewPrint ? [...prints, { build, print, view }].slice(-MAX_PRINTS) : prints,
    });

    return true;
  }

  async #saveNext(last: Promise<void>): Promise<void> {
    await last;

    try {
      await this.#save();
    } catch {
      // Without its file, the next start knows nothing of these pages.
    }
  }

  async #save(): Promise<void> {
    const uses: SavedUses = {
      lasts: Object.fromEntries(this.#lasts),
      pages: Object.fromEntries(this.#pages),
    };

    await mkdir(path.dirname(this.#file), { recursive: true });
    await writeFile(`${this.#file}.new`, JSON.stringify(uses));
    await rename(`${this.#file}.new`, this.#file);
  }
}
