import { watch } from 'node:fs';

import { readOutput } from './run-program.ts';

// Git writes several files for one commit.
const REST_MS = 1000;

// Calls `onCommit` after Git worked in the repository, which is more often than there is a commit.
export async function watchCommits(
  repository: string,
  onCommit: () => void,
  signal: AbortSignal,
): Promise<void> {
  const folder = await readOutput('git', ['rev-parse', '--absolute-git-dir'], repository);
  let rest: NodeJS.Timeout | undefined = undefined;

  const watcher = watch(folder, { signal }, () => {
    clearTimeout(rest);
    rest = setTimeout(onCommit, REST_MS);
  });

  // Without the watch, the next save of a file tells the commit.
  watcher.on('error', () => {
    watcher.close();
  });

  signal.addEventListener('abort', () => {
    clearTimeout(rest);
  });
}
