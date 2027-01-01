import type { PageUseList, SeenPage } from '#server/page-uses.ts';

import { STATE_USE } from '#server/page-uses.ts';

// One answer of the server holds this many states and characters at most, so it stays under the limit of a message.
const PAGES_PER_LIST = 200;
const MAX_LIST_LENGTH = 4_000_000;

// The page of a big product needs a tenth of it.
const MAX_USE_LENGTH = 500_000;

// The looks of one state in one version, in all its sizes, themes and languages.
const MAX_PRINTS = 40;

function listNames(names: readonly string[]): string[] {
  return [...new Set(names)].toSorted();
}

// What the pages of one board used while somebody looked at them.
export class PageUseStore {
  readonly #sql: SqlStorage;

  public constructor(sql: SqlStorage) {
    this.#sql = sql;
  }

  // Answers whether the board learned something. Most pages are the same each time, and those write nothing.
  public save(pages: readonly SeenPage[]): boolean {
    const findings = pages.map((page) => {
      const [version] = this.#sql.exec('SELECT 1 FROM versions WHERE id = ?', page.build);

      return version !== undefined && this.#savePage(page);
    });

    return findings.some(Boolean);
  }

  public list(after: number): PageUseList {
    const found = this.#sql
      .exec<{
        id: number;
        state_id: string;
        use: string;
      }>(
        'SELECT id, state_id, use FROM page_uses WHERE id > ? ORDER BY id LIMIT ?',
        after,
        PAGES_PER_LIST,
      )
      .toArray();

    let length = 0;

    const rows = found.filter(({ use }) => {
      length += use.length;

      return length <= MAX_LIST_LENGTH;
    });

    return {
      last: rows.at(-1)?.id ?? after,
      uses: rows.map(({ state_id: id, use }) => {
        const { classes, functions } = STATE_USE.parse(JSON.parse(use));

        return { classes, functions, id };
      }),
    };
  }

  // The states whose pages looked the same in both versions.
  public listSame(before: string, now: string): ReadonlySet<string> {
    const rows = this.#sql
      .exec<{ id: string }>(
        `SELECT DISTINCT state_id AS id FROM page_prints AS one
         JOIN page_prints AS other USING (state_id, view, print)
         WHERE one.version_id = ? AND other.version_id = ?`,
        before,
        now,
      )
      .toArray();

    return new Set(rows.map(({ id }) => id));
  }

  public deleteUses(): void {
    this.#sql.exec('DELETE FROM page_uses');
  }

  #savePage({ build, classes, functions, id, print, view }: SeenPage): boolean {
    const use = JSON.stringify({ classes: listNames(classes), functions: listNames(functions) });

    if (use.length > MAX_USE_LENGTH) {
      return false;
    }

    // A new number tells the publisher that this one is new.
    const { rowsWritten: useCount } = this.#sql.exec(
      `INSERT OR REPLACE INTO page_uses (state_id, use)
       SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM page_uses WHERE state_id = ?1 AND use = ?2)`,
      id,
      use,
    );

    if (print === null) {
      return useCount > 0;
    }

    const { rowsWritten: printCount } = this.#sql.exec(
      `INSERT OR IGNORE INTO page_prints (version_id, state_id, view, print)
       SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT COUNT(*) FROM page_prints WHERE version_id = ?1 AND state_id = ?2) < ?5`,
      build,
      id,
      view,
      print,
      MAX_PRINTS,
    );

    return useCount + printCount > 0;
  }
}
