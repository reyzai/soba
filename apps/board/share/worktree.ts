import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

import { readOutput, runProgram } from './run-program.ts';

// Node and the shell look for packages in each folder above a checkout. Everybody can write into `/tmp` on Linux, so
// another person could put a program there. Nobody else can write into this folder.
const CHECKOUTS_FOLDER = '.soba/checkouts';

interface WorktreeOptions {
  readonly commit: string;
  readonly signal: AbortSignal;
}

// Checks a commit out into a folder of its own while the work runs. The files of the person stay as they are.
export async function withWorktree(
  { commit, signal }: WorktreeOptions,
  work: (folder: string) => Promise<void>,
): Promise<void> {
  const checkouts = path.join(homedir(), CHECKOUTS_FOLDER);

  await mkdir(checkouts, { recursive: true });

  const parent = await mkdtemp(path.join(checkouts, 'repo-'));
  const folder = path.join(parent, 'repo');

  try {
    await runProgram('git', ['worktree', 'add', '--quiet', '--detach', folder, commit], {
      cwd: process.cwd(),
      signal,
    });

    await work(folder);
  } finally {
    // A checkout that did not start has nothing to remove, so a failure here is no news.
    await readOutput('git', ['worktree', 'remove', '--force', folder]);
    await rm(parent, { force: true, recursive: true });
  }
}
