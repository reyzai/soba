import type { Looks, ScopeStart } from '#server/version-changes.ts';

import { RETENTION_MS } from '#server/retention.ts';
import { listChangedIds, LOOKS, SCOPE_STARTS } from '#server/version-changes.ts';

// What changed between the versions of one board. The rows go with their version.
export class VersionChangeStore {
  readonly #sql: SqlStorage;

  public constructor(sql: SqlStorage) {
    this.#sql = sql;
  }

  public saveLooks(versionId: string, looks: Looks): void {
    this.#sql.exec(
      `INSERT INTO version_changes (version_id, looks) VALUES (?, ?)
       ON CONFLICT DO UPDATE SET looks = excluded.looks`,
      versionId,
      JSON.stringify(looks),
    );
  }

  // The board shows the pages of a start, so its version stays as long as an old one.
  public saveStarts(versionId: string, starts: readonly ScopeStart[]): void {
    this.#sql.exec(
      `INSERT INTO version_changes (version_id, starts) VALUES (?, ?)
       ON CONFLICT DO UPDATE SET starts = excluded.starts`,
      versionId,
      JSON.stringify({ starts }),
    );

    const versionIds = starts.flatMap(({ before, now }) =>
      now === null ? [before] : [before, now],
    );

    this.#sql.exec(
      `UPDATE versions SET expires_at = max(expires_at, ?)
       WHERE id IN (SELECT value FROM json_each(?))`,
      Date.now() + RETENTION_MS,
      JSON.stringify(versionIds),
    );
  }

  public listStarts(versionId: string): readonly ScopeStart[] {
    const [row] = this.#sql.exec<{ starts: string | null }>(
      'SELECT starts FROM version_changes WHERE version_id = ?',
      versionId,
    );

    const starts = row?.starts ?? null;

    return starts === null ? [] : SCOPE_STARTS.parse(JSON.parse(starts)).starts;
  }

  // Null while nobody compared the pages. For the version before, the nearest one before it can stand in: the
  // publisher skips a version when the next one follows soon.
  public listChangedIds(before: string, now: string): readonly string[] | null {
    const earlierLooks = this.#readLooks(before) ?? this.#readLooks(this.#findCompared(before));
    const looks = this.#readLooks(now);

    return earlierLooks === null || looks === null ? null : listChangedIds(earlierLooks, looks);
  }

  // The last version with looks that the board showed before this one.
  #findCompared(versionId: string): string {
    const [version] = this.#sql.exec<{ id: string }>(
      `SELECT id FROM versions JOIN version_changes ON version_id = id
       WHERE looks IS NOT NULL
       AND publication < (SELECT publication FROM versions WHERE id = ?)
       ORDER BY publication DESC LIMIT 1`,
      versionId,
    );

    return version?.id ?? '';
  }

  #readLooks(versionId: string): Looks | null {
    const [row] = this.#sql.exec<{ looks: string | null }>(
      'SELECT looks FROM version_changes WHERE version_id = ?',
      versionId,
    );

    const looks = row?.looks ?? null;

    return looks === null ? null : LOOKS.parse(JSON.parse(looks));
  }
}
