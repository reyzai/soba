import { createHash } from 'node:crypto';

const LIVE = 'live:';
const BRANCH_HASH_LENGTH = 16;

// A branch can hold a secret or the name of a person, and the name of a board stands in addresses
// and logs. So the name holds a hash of the branch, and the list of boards holds the branch itself.
export function toLiveBoard(personId: string, branch: string): string {
  const branchHash = createHash('sha256').update(`${personId}:${branch}`).digest('hex');

  return `${LIVE}${personId}:${branchHash.slice(0, BRANCH_HASH_LENGTH)}`;
}

export function isLiveBoard(boardName: string): boolean {
  return boardName.startsWith(LIVE);
}

// The board of a branch belongs to nobody.
export function findOwnerId(boardName: string): string | null {
  return isLiveBoard(boardName) ? (boardName.split(':')[1] ?? null) : null;
}

export function isOwnLiveBoard(personId: string, boardName: string): boolean {
  return boardName.startsWith(`${LIVE}${personId}:`);
}
