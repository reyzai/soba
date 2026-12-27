export const BRANCH_PREFIX = 'branch:';

// The board of a git branch, which CI publishes.
export function toBranchBoard(branch: string): string {
  return `${BRANCH_PREFIX}${branch}`;
}
