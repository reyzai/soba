import { readOutput } from './run-program.ts';

// The commit that is checked out. A folder without one gives nothing.
export async function findGitCommit(): Promise<string | undefined> {
  const commit = await readOutput('git', ['rev-parse', '--verify', '--quiet', 'HEAD']);

  return commit === '' ? undefined : commit;
}
