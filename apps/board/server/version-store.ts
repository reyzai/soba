import { createHash } from 'node:crypto';

import type { CreatedVersion, Manifest } from '#server/version.ts';

import { RETENTION_MS } from '#server/retention.ts';

// One day. An upload that nobody published by then is abandoned.
const UPLOAD_LIFETIME_MS = 86_400_000;

// R2 deletes this many objects per call.
const MAX_DELETED_KEYS = 1000;

const CURRENT_VERSION = 'current-version';

export interface Upload {
  readonly generation: string;
  readonly key: string;
}

export type UploadOutcome = 'interrupted' | 'stored' | 'unknown-file';

export type PublishOutcome = 'files-missing' | 'published' | 'unknown-version';

/*
 * The versions of one board. The board's own SQLite holds which files each version names, and R2
 * holds each file once per board, under its hash. No board shares a file with another one, so a
 * board can delete its files without asking the others. The runtime commits writes with no `await`
 * between them together, so each method below switches the board in one step.
 */
export class VersionStore {
  readonly #boardName: string;
  // A clean-up gives a new one, and so does a start of the board. An upload of an earlier generation
  // cannot know that its file is still there.
  #generation = crypto.randomUUID();
  readonly #storage: DurableObjectStorage;
  readonly #stories: R2Bucket;

  public constructor(storage: DurableObjectStorage, stories: R2Bucket, boardName: string) {
    this.#boardName = boardName;
    this.#storage = storage;
    this.#stories = stories;
  }

  public readCurrentVersion(): string | undefined {
    return this.#storage.kv.get<string>(CURRENT_VERSION);
  }

  public hasVersion(id: string): boolean {
    const [version] = this.#storage.sql.exec('SELECT 1 FROM versions WHERE id = ?', id);

    return version !== undefined;
  }

  // Takes the order in which the board showed the versions.
  public findPreviousVersion(id: string): string | undefined {
    const [previous] = this.#storage.sql.exec<{ id: string }>(
      `SELECT id FROM versions
       WHERE publication < (SELECT publication FROM versions WHERE id = ?)
       ORDER BY publication DESC LIMIT 1`,
      id,
    );

    return previous?.id;
  }

  public createVersion(manifest: Manifest): CreatedVersion {
    const id = this.#toVersionId(manifest);
    const files = JSON.stringify(manifest.files);
    const { sql } = this.#storage;

    // SQLite's `max` of a null is null, so the current version keeps no expiry.
    sql.exec(
      `INSERT INTO versions (id, expires_at) VALUES (?, ?)
       ON CONFLICT DO UPDATE SET expires_at = max(expires_at, excluded.expires_at)`,
      id,
      Date.now() + UPLOAD_LIFETIME_MS,
    );

    sql.exec(
      `INSERT OR IGNORE INTO version_files (version_id, path, hash)
       SELECT ?, key, value FROM json_each(?)`,
      id,
      files,
    );

    sql.exec('INSERT OR IGNORE INTO files (hash) SELECT value FROM json_each(?)', files);

    return { id, missing: this.#listMissingFiles(id) };
  }

  // Answers nothing for a file that no version of the board names.
  public startUpload(hash: string): Upload | undefined {
    return this.#hasFile(hash)
      ? { generation: this.#generation, key: this.#toKey(hash) }
      : undefined;
  }

  // The caller lets no other upload in until this ends, or this could delete its file.
  public async completeUpload(hash: string, generation: string): Promise<UploadOutcome> {
    if (!this.#hasFile(hash)) {
      await this.#stories.delete(this.#toKey(hash));

      return 'unknown-file';
    }

    if (generation !== this.#generation) {
      return 'interrupted';
    }

    this.#storage.sql.exec('UPDATE files SET stored = 1 WHERE hash = ?', hash);

    return 'stored';
  }

  public findFileKey(versionId: string, path: string): string | undefined {
    const [file] = this.#storage.sql.exec<{ hash: string }>(
      'SELECT hash FROM version_files WHERE version_id = ? AND path = ?',
      versionId,
      path,
    );

    return file === undefined ? undefined : this.#toKey(file.hash);
  }

  // The files with this name in the Storybooks of a version. Each Storybook has a folder of its own.
  public listFileKeys(versionId: string, name: string): string[] {
    const files = this.#storage.sql.exec<{ hash: string }>(
      "SELECT hash FROM version_files WHERE version_id = ? AND path GLOB '*/' || ? ORDER BY path",
      versionId,
      name,
    );

    return [...files].map(({ hash }) => this.#toKey(hash));
  }

  public publishVersion(id: string): PublishOutcome {
    if (!this.hasVersion(id)) {
      return 'unknown-version';
    }

    if (this.#listMissingFiles(id).length > 0) {
      return 'files-missing';
    }

    const previousId = this.readCurrentVersion();

    if (previousId !== undefined) {
      this.#storage.sql.exec(
        'UPDATE versions SET expires_at = ? WHERE id = ?',
        Date.now() + RETENTION_MS,
        previousId,
      );
    }

    this.#storage.sql.exec(
      `UPDATE versions SET expires_at = NULL,
       publication = (SELECT ifnull(max(publication), 0) + 1 FROM versions) WHERE id = ?`,
      id,
    );

    this.#storage.kv.put(CURRENT_VERSION, id);

    return 'published';
  }

  // Lets every version expire now, the current one too. The next clean-up deletes them.
  public expireVersions(): void {
    this.#storage.sql.exec('UPDATE versions SET expires_at = ?', Date.now());
    this.#storage.kv.delete(CURRENT_VERSION);
  }

  public readNextVersionExpiry(): number | undefined {
    const { expiry } = this.#storage.sql
      .exec<{ expiry: number | null }>('SELECT min(expires_at) AS expiry FROM versions')
      .one();

    return expiry ?? undefined;
  }

  // The caller lets no upload in until this ends. A file that a new version claims in the middle
  // would count as stored, and then go.
  public async deleteExpiredVersions(): Promise<void> {
    const { sql } = this.#storage;

    this.#generation = crypto.randomUUID();

    sql.exec('DELETE FROM versions WHERE expires_at <= ?', Date.now());
    sql.exec('DELETE FROM version_files WHERE version_id NOT IN (SELECT id FROM versions)');

    // The rows go last. A clean-up that breaks off leaves files that count as missing, and the next
    // one deletes them.
    const unused = sql.exec<{ hash: string }>(
      `UPDATE files SET stored = 0 WHERE hash NOT IN (SELECT hash FROM version_files)
       RETURNING hash`,
    );

    const keys = [...unused].map(({ hash }) => this.#toKey(hash));
    const batchCount = Math.ceil(keys.length / MAX_DELETED_KEYS);

    const batches = Array.from({ length: batchCount }, (_batch, index) =>
      keys.slice(index * MAX_DELETED_KEYS, (index + 1) * MAX_DELETED_KEYS),
    );

    await Promise.all(batches.map(async (batch) => this.#stories.delete(batch)));

    sql.exec('DELETE FROM files WHERE hash NOT IN (SELECT hash FROM version_files)');
  }

  #hasFile(hash: string): boolean {
    const [file] = this.#storage.sql.exec('SELECT 1 FROM files WHERE hash = ?', hash);

    return file !== undefined;
  }

  #listMissingFiles(versionId: string): string[] {
    const files = this.#storage.sql.exec<{ hash: string }>(
      `SELECT DISTINCT hash FROM files JOIN version_files USING (hash)
       WHERE version_id = ? AND stored = 0 ORDER BY hash`,
      versionId,
    );

    return [...files].map(({ hash }) => hash);
  }

  #toKey(hash: string): string {
    return `files/${this.#boardName}/${hash}`;
  }

  // The same files give the same ID, so a second upload of them is no new version.
  #toVersionId({ files }: Manifest): string {
    const entries = Object.entries(files).toSorted(([one], [other]) => (one < other ? -1 : 1));

    return createHash('sha256').update(JSON.stringify(entries)).digest('hex');
  }
}
