import { BRANCH_PREFIX, toBranchBoard } from '#server/branch-board.ts';

/*
 * A browser registers no service worker under a path that holds an encoded slash, and the mocked
 * network of a story is one. So the path writes `:` for the `/` of a git branch. Git allows no `:` in
 * the name of a branch, so two branches never share a path.
 */
export function toVersionPath(boardName: string, versionId: string): string {
  return `/boards/${encodeURIComponent(boardName.replaceAll('/', ':'))}/versions/${versionId}`;
}

// Takes the decoded name in a path.
export function toBoardName(pathName: string): string {
  return pathName.startsWith(BRANCH_PREFIX)
    ? toBranchBoard(pathName.slice(BRANCH_PREFIX.length).replaceAll(':', '/'))
    : pathName;
}
