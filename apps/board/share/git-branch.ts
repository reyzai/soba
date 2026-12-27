import { readOutput } from './run-program.ts';

// The branch of the worktree that the command runs in.
export async function findGitBranch(): Promise<string> {
  const branch = await readOutput('git', ['branch', '--show-current']);

  if (branch === '') {
    throw new Error('Your board belongs to a git branch. Switch to a branch, and try again.');
  }

  return branch;
}
