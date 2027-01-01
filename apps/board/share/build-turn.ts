import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';

const FOLDER = '.soba';
const FILE = 'build-turn.sqlite';
const CHECK_MS = 300;

// SQLite says with it that another connection has the lock.
const SQLITE_BUSY = 5;
const LOCK_ERROR = z.object({ errcode: z.literal(SQLITE_BUSY) });

// A build that hangs stops the builds of no other project for longer.
const LONGEST_WAIT_MS = 600_000;

function takeTurn(database: DatabaseSync): boolean {
  try {
    database.exec('BEGIN EXCLUSIVE');

    return true;
  } catch (error) {
    if (LOCK_ERROR.safeParse(error).success) {
      return false;
    }

    throw error;
  }
}

async function waitForTurn(database: DatabaseSync, endsAt: number): Promise<void> {
  if (!takeTurn(database) && Date.now() < endsAt) {
    await setTimeout(CHECK_MS);
    await waitForTurn(database, endsAt);
  }
}

/*
 * Runs one build at a time on this computer, over all commands and projects. Each one takes some cores and up to 3 GB.
 * The system gives the lock of the database back when its process ends, so a command that breaks off blocks nobody.
 */
export async function runInTurn<Result>(run: () => Promise<Result>): Promise<Result> {
  const folder = path.join(homedir(), FOLDER);

  await mkdir(folder, { recursive: true });

  const database = new DatabaseSync(path.join(folder, FILE), { timeout: 0 });

  try {
    await waitForTurn(database, Date.now() + LONGEST_WAIT_MS);

    return await run();
  } finally {
    database.close();
  }
}
