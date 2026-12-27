import { isOwnLiveBoard, toLiveBoard } from '#server/live-board.ts';

import { openAccessSession } from './access.ts';
import { BoardClient } from './board-client.ts';
import { findGitBranch } from './git-branch.ts';
import { findGitCommit } from './git-commit.ts';

interface OpenBoard {
  readonly name: string;
  readonly server: BoardClient;
}

// The live board of the person for a git branch.
export async function openLiveBoard(address: string, branch: string): Promise<OpenBoard> {
  const { headers, personId } = await openAccessSession(address);

  if (personId === undefined) {
    throw new Error('Give the board of the branch: --board branch:<git branch>');
  }

  const name = toLiveBoard(personId, branch);

  return { name, server: new BoardClient({ address, board: name, headers, title: branch }) };
}

// The name of a live board does not tell its branch, so only the branch that is checked out can be it.
export async function openNamedBoard(address: string, name: string): Promise<OpenBoard> {
  const { headers, personId } = await openAccessSession(address);

  // CI builds what it checked out.
  if (personId === undefined) {
    const commit = await findGitCommit();

    return { name, server: new BoardClient({ address, board: name, commit, headers }) };
  }

  if (!isOwnLiveBoard(personId, name)) {
    return { name, server: new BoardClient({ address, board: name, headers }) };
  }

  const board = await openLiveBoard(address, await findGitBranch());

  if (board.name !== name) {
    throw new Error(
      `${name} is your board of another branch. Switch to it, and leave out --board.`,
    );
  }

  return board;
}
