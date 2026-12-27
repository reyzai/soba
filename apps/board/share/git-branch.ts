import { readOutput } from './run-program.ts';

// The branch of the worktree that the command runs in. It is empty when a commit is checked out in place of one.
export async function readGitBranch(): Promise<string> {
  return readOutput('git', ['branch', '--show-current']);
}

export async function findGitBranch(): Promise<string> {
  const branch = await readGitBranch();

  if (branch === '') {
    throw new Error('Your board belongs to a git branch. Switch to a branch, and try again.');
  }

  return branch;
}
