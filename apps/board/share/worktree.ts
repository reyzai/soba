import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { readOutput, runProgram } from './run-program.ts';

interface WorktreeOptions {
  readonly commit: string;
  readonly signal: AbortSignal;
}

// Checks a commit out into a folder of its own while the work runs. The files of the person stay as they are.
export async function withWorktree(
  { commit, signal }: WorktreeOptions,
  work: (folder: string) => Promise<void>,
): Promise<void> {
  const parent = await mkdtemp(path.join(tmpdir(), 'soba-texts-'));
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
