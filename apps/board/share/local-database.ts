import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { CACHE_FOLDER } from './cache-folder.ts';
import { hasFile } from './has-file.ts';
import { readOutput } from './run-program.ts';

// How long a change waits for another board of the same folder.
const BUSY_TIMEOUT_MS = 5000;

/*
 * The database is in the folder that git has for this worktree. So nobody commits it, a clean install leaves
 * it, and each worktree has its own. Two settings files of one worktree have two databases.
 */
async function findDatabaseFile(folder: string): Promise<string> {
  const args = ['rev-parse', '--absolute-git-dir', '--show-prefix'];
  const output = await readOutput('git', args, folder);
  const [gitFolder = '', prefix = ''] = output.split('\n');

  const databaseFolder =
    gitFolder === '' ? path.join(folder, CACHE_FOLDER) : path.join(gitFolder, 'soba', prefix);

  return path.join(databaseFolder, 'comments.sqlite');
}

// Takes the folder of the settings.
export async function openLocalDatabase(folder: string): Promise<DatabaseSync> {
  const file = await findDatabaseFile(folder);

  await mkdir(path.dirname(file), { recursive: true });

  return new DatabaseSync(file, { timeout: BUSY_TIMEOUT_MS });
}

// Asks the database and not the board, which does not always run. It has no database before its first start.
export async function hasLocalThread(folder: string, threadId: number): Promise<boolean> {
  const file = await findDatabaseFile(folder);

  if (!(await hasFile(file))) {
    return false;
  }

  using database = new DatabaseSync(file, { readOnly: true, timeout: BUSY_TIMEOUT_MS });

  return database.prepare('SELECT id FROM threads WHERE id = ?').get(threadId) !== undefined;
}
