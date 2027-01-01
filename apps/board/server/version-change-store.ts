import type {
  Looks,
  NewComparison,
  PairComparison,
  SavedComparison,
  ScopeStart,
  VersionChanges,
} from '#server/version-changes.ts';

import { PageUseStore } from '#server/page-use-store.ts';
import { RETENTION_MS } from '#server/retention.ts';
import {
  isKnownLook,
  listChangedIds,
  LOOKS,
  SAVED_COMPARISON,
  SCOPE_STARTS,
} from '#server/version-changes.ts';

// A computer that compares tells how far it is each 30 seconds. A busy one can be late.
const SILENCE_LIMIT_MS = 90_000;

interface VersionRow {
  readonly comparison: SavedComparison | null;
  readonly looks: Looks | null;
  readonly starts: readonly ScopeStart[] | null;
}

interface ShownRow {
  // The row is the one of an earlier version.
  readonly isEarlier: boolean;
  readonly row: VersionRow;
}

const NO_ROW: VersionRow = { comparison: null, looks: null, starts: null };

function toStatus({ hasFailed, savedAt }: SavedComparison): 'failed' | 'running' | 'stopped' {
  if (hasFailed) {
    return 'failed';
  }

  return savedAt < Date.now() - SILENCE_LIMIT_MS ? 'stopped' : 'running';
}

// The looks that are there until now.
function toKnownLooks({ comparison, looks }: VersionRow): Looks | null {
  return looks ?? comparison?.looks ?? null;
}

function toProgress(
  comparison: SavedComparison | null,
): Pick<PairComparison, 'checkedCount' | 'stateCount' | 'status'> {
  return comparison === null
    ? { checkedCount: 0, stateCount: 0, status: 'done' }
    : {
        checkedCount: comparison.checkedCount,
        stateCount: comparison.stateCount,
        status: toStatus(comparison),
      };
}

// What changed between the versions of one board. The rows go with their version.
export class VersionChangeStore {
  public readonly uses: PageUseStore;
  readonly #sql: SqlStorage;

  public constructor(sql: SqlStorage) {
    this.#sql = sql;
    this.uses = new PageUseStore(sql);
  }

  public saveLooks(versionId: string, looks: Looks): void {
    this.#sql.exec(
      `INSERT INTO version_changes (version_id, looks) VALUES (?, ?)
       ON CONFLICT DO UPDATE SET looks = excluded.looks, comparison = NULL`,
      versionId,
      JSON.stringify(looks),
    );
  }

  public saveComparison(versionId: string, comparison: NewComparison): void {
    this.#sql.exec(
      `INSERT INTO version_changes (version_id, comparison) VALUES (?, ?)
       ON CONFLICT DO UPDATE SET comparison = excluded.comparison`,
      versionId,
      JSON.stringify({ ...comparison, savedAt: Date.now() } satisfies SavedComparison),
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

  // A new version has the starts of the one before until its own comparison begins.
  public listStarts(versionId: string): readonly ScopeStart[] {
    return (
      this.#readRow(versionId).starts ?? this.#readRow(this.#findStarted(versionId)).starts ?? []
    );
  }

  public readChanges(before: string, now: string): VersionChanges {
    const sameIds = this.uses.listSame(before, now);
    const earlier = this.#readEarlierRow(before);
    const { isEarlier, row } = this.#readNow(now);
    const shown = toKnownLooks(row);

    if (
      shown === null ||
      (earlier.comparison === null && earlier.looks === null && row.comparison === null)
    ) {
      return { changedIds: null, comparison: null };
    }

    const earlierLooks = toKnownLooks(earlier) ?? {};
    const changedIds = listChangedIds(earlierLooks, shown).filter((id) => !sameIds.has(id));

    // A whole set of looks also tells that the version has no such state.
    const checkedIds = Object.keys(shown).filter(
      (id) =>
        sameIds.has(id) ||
        (isKnownLook(shown[id]) &&
          (isKnownLook(earlierLooks[id]) ||
            (earlier.looks !== null && !Object.hasOwn(earlierLooks, id)))),
    );

    const isWhole = checkedIds.length === Object.keys(shown).length;

    if (!isEarlier && row.looks !== null && earlier.looks !== null && isWhole) {
      return { changedIds, comparison: null };
    }

    return {
      changedIds: null,
      comparison: {
        ...toProgress(row.looks === null ? row.comparison : earlier.comparison),
        changedIds,
        checkedIds: isEarlier ? [] : checkedIds,
        isEarlier,
      },
    };
  }

  // The nearest compared version before it can stand in: the publisher skips a version when the next one follows soon.
  #readEarlierRow(versionId: string): VersionRow {
    const row = this.#readRow(versionId);
    const isComparing = row.comparison !== null && toStatus(row.comparison) === 'running';

    return row.looks !== null || isComparing
      ? row
      : { ...row, looks: this.#readRow(this.#findCompared(versionId)).looks };
  }

  // An earlier version stands in only until somebody starts to compare this one.
  #readNow(versionId: string): ShownRow {
    const row = this.#readRow(versionId);
    const isEarlier = row.looks === null && row.comparison === null;

    return { isEarlier, row: isEarlier ? this.#readRow(this.#findStarted(versionId)) : row };
  }

  // The last version with looks that the board showed before this one.
  #findCompared(versionId: string): string {
    return this.#findEarlier(versionId, 'looks IS NOT NULL');
  }

  // The same, also when its comparison is not complete.
  #findStarted(versionId: string): string {
    return this.#findEarlier(versionId, '(looks IS NOT NULL OR comparison IS NOT NULL)');
  }

  #findEarlier(versionId: string, condition: string): string {
    const [version] = this.#sql.exec<{ id: string }>(
      `SELECT id FROM versions JOIN version_changes ON version_id = id
       WHERE ${condition}
       AND publication < (SELECT publication FROM versions WHERE id = ?)
       ORDER BY publication DESC LIMIT 1`,
      versionId,
    );

    return version?.id ?? '';
  }

  #readRow(versionId: string): VersionRow {
    const [row] = this.#sql.exec<{
      comparison: string | null;
      looks: string | null;
      starts: string | null;
    }>('SELECT comparison, looks, starts FROM version_changes WHERE version_id = ?', versionId);

    return row === undefined
      ? NO_ROW
      : {
          comparison:
            row.comparison === null ? null : SAVED_COMPARISON.parse(JSON.parse(row.comparison)),
          looks: row.looks === null ? null : LOOKS.parse(JSON.parse(row.looks)),
          starts: row.starts === null ? null : SCOPE_STARTS.parse(JSON.parse(row.starts)).starts,
        };
  }
}
