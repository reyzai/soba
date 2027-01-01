import type { Sql } from '#server/sql.ts';

import { readFirstRow } from '#server/sql.ts';

const VERSIONS = `
  -- The current version alone has no expiry.
  CREATE TABLE versions (id TEXT PRIMARY KEY, expires_at INTEGER);
  CREATE TABLE files (hash TEXT PRIMARY KEY, stored INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE version_files (
    version_id TEXT NOT NULL,
    path TEXT NOT NULL,
    hash TEXT NOT NULL,
    PRIMARY KEY (version_id, path)
  ) WITHOUT ROWID;
  CREATE INDEX version_files_by_hash ON version_files (hash);
`;

const THREADS = `
  -- AUTOINCREMENT gives no ID twice, so an old address never names a new thread.
  CREATE TABLE threads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    place TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    anchor TEXT,
    status TEXT NOT NULL DEFAULT 'open'
  );
  CREATE TABLE comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
    author TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL,
    edited_at TEXT
  );
  CREATE INDEX comments_by_thread ON comments (thread_id);
`;

const REQUESTS = `
  -- The thread has no reference, so a repeated request finds out that its thread is deleted.
  CREATE TABLE requests (
    author_id TEXT NOT NULL,
    id TEXT NOT NULL,
    body_hash TEXT NOT NULL,
    thread_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (author_id, id)
  ) WITHOUT ROWID;
`;

const FINGERPRINTS = `
  -- Grows with each publication, so it orders the versions that a board showed.
  ALTER TABLE versions ADD COLUMN publication INTEGER;
  CREATE TABLE fingerprints (
    version_id TEXT PRIMARY KEY REFERENCES versions (id) ON DELETE CASCADE,
    content TEXT NOT NULL
  );
`;

const APPROVALS = `
  CREATE TABLE approvals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    state TEXT NOT NULL,
    environment_hash TEXT NOT NULL,
    fingerprints TEXT NOT NULL,
    person_id TEXT NOT NULL,
    person TEXT NOT NULL,
    approved_at TEXT NOT NULL,
    UNIQUE (state, person_id, environment_hash, fingerprints)
  );
`;

const REQUEST_EXPIRY = `
  CREATE INDEX requests_by_created_at ON requests (created_at);
`;

// A board that holds fingerprints and approvals loses them, and nothing else.
const FINGERPRINT_REMOVAL = `
  DROP TABLE fingerprints;
  DROP TABLE approvals;
`;

const TEXT_EDITS = `
  -- An edit without a publication is a later text for the same place.
  CREATE TABLE text_edits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    catalog TEXT NOT NULL,
    key TEXT NOT NULL,
    locale TEXT NOT NULL,
    path TEXT NOT NULL,
    file TEXT NOT NULL,
    old_text TEXT NOT NULL,
    new_text TEXT NOT NULL,
    placeholders TEXT NOT NULL,
    people TEXT NOT NULL,
    saved_at TEXT NOT NULL,
    published_at TEXT,
    published_by TEXT
  );
  CREATE UNIQUE INDEX text_edits_by_place
    ON text_edits (catalog, key, locale, path, published_at IS NULL);
`;

const TEXT_PULL_REQUESTS = `
  ALTER TABLE text_edits ADD COLUMN pull_request TEXT;
  ALTER TABLE text_edits ADD COLUMN conflict TEXT;
`;

const TEXT_REFUSALS = `
  ALTER TABLE text_edits ADD COLUMN refusal TEXT;
`;

const TEXTS_IN_CODE = `
  ALTER TABLE text_edits ADD COLUMN code_text TEXT;
`;

const MENTIONS = `
  -- A comment from before has none.
  ALTER TABLE comments ADD COLUMN mentions TEXT;
  -- The people whom a comment mentions, until they look at its thread.
  CREATE TABLE unread_mentions (
    person_id TEXT NOT NULL,
    comment_id INTEGER NOT NULL REFERENCES comments (id) ON DELETE CASCADE,
    PRIMARY KEY (person_id, comment_id)
  ) WITHOUT ROWID;
  CREATE INDEX unread_mentions_by_comment ON unread_mentions (comment_id);
`;

const UNREAD_REASONS = `
  -- A comment also waits for the people who wrote in its thread, and for the owner of its board.
  ALTER TABLE unread_mentions RENAME TO unread_comments;
  ALTER TABLE unread_comments ADD COLUMN reason TEXT NOT NULL DEFAULT 'mention';
`;

const VERSION_CHANGES = `
  CREATE TABLE version_changes (
    version_id TEXT PRIMARY KEY REFERENCES versions (id) ON DELETE CASCADE,
    looks TEXT,
    starts TEXT
  );
`;

const COMPARISONS = `
  -- How far the publisher is, until the looks are there.
  ALTER TABLE version_changes ADD COLUMN comparison TEXT;
`;

const PAGE_USES = `
  -- The code that the page of each state ran when somebody looked at it last.
  CREATE TABLE page_uses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    state_id TEXT NOT NULL UNIQUE,
    use TEXT NOT NULL
  );

  -- What the pages of a version looked like.
  CREATE TABLE page_prints (
    version_id TEXT NOT NULL REFERENCES versions (id) ON DELETE CASCADE,
    state_id TEXT NOT NULL,
    view TEXT NOT NULL,
    print TEXT NOT NULL,
    PRIMARY KEY (version_id, state_id, view, print)
  ) WITHOUT ROWID;
`;

// In the order in which a board runs them. A board that ran one never runs it again, so a change of
// the tables is a new entry at the end.
const MIGRATIONS = [
  VERSIONS,
  THREADS,
  REQUESTS,
  FINGERPRINTS,
  APPROVALS,
  REQUEST_EXPIRY,
  FINGERPRINT_REMOVAL,
  TEXT_EDITS,
  TEXT_PULL_REQUESTS,
  TEXT_REFUSALS,
  TEXTS_IN_CODE,
  MENTIONS,
  UNREAD_REASONS,
  VERSION_CHANGES,
  COMPARISONS,
  PAGE_USES,
];

// Each board has a database of its own, so each one brings itself up to date when it starts. The
// runtime commits writes with no `await` between them together, so no migration stops half-way.
export function migrate(sql: Sql): void {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS _sql_schema_migrations (
      id INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  const { lastId } = readFirstRow(
    sql.exec<{ lastId: number }>(
      'SELECT coalesce(max(id), 0) AS lastId FROM _sql_schema_migrations',
    ),
  );

  for (const [index, migration] of MIGRATIONS.slice(lastId).entries()) {
    sql.exec(migration);
    sql.exec('INSERT INTO _sql_schema_migrations (id) VALUES (?)', lastId + index + 1);
  }
}
