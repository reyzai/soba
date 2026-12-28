import type { Config } from '@soba/config';

import { isOwnLiveBoard, toLiveBoard } from '#server/live-board.ts';
import { findProjectId, toProjectBoard } from '#server/project-board.ts';

import { openAccessSession } from './access.ts';
import { BoardClient } from './board-client.ts';
import { findBoardProject } from './board-project.ts';
import { findGitBranch } from './git-branch.ts';
import { findGitCommit } from './git-commit.ts';
import { readProjectClaim } from './project-claim.ts';

interface BoardServer {
  readonly address: string;
  // A folder without the settings publishes to the default project.
  readonly config: Config | undefined;
}

interface OpenBoard {
  readonly name: string;
  readonly server: BoardClient;
}

// The live board of the person for a git branch.
export async function openLiveBoard(
  { address, config }: BoardServer,
  branch: string,
): Promise<OpenBoard> {
  const { headers, personId } = await openAccessSession(address);

  if (personId === undefined) {
    throw new Error(
      'This command runs as CI, because the shell has a service token of Cloudflare Access. CI has no live board, so give it the board of a branch: --board branch:<git branch>. A person runs this first: unset CF_ACCESS_CLIENT_ID CF_ACCESS_CLIENT_SECRET',
    );
  }

  const project = await findBoardProject({ address, headers }, config?.project);
  const name = toProjectBoard(project, toLiveBoard(personId, branch));
  const claim = await readProjectClaim(config);

  return { name, server: new BoardClient({ address, board: name, claim, headers, title: branch }) };
}

// The name of a live board does not tell its branch, so only the branch that is checked out can be it.
export async function openNamedBoard(
  { address, config }: BoardServer,
  board: string,
): Promise<OpenBoard> {
  const { headers, personId } = await openAccessSession(address);
  const project = await findBoardProject({ address, headers }, config?.project);
  // The name in the address of a board has the project already.
  const name = findProjectId(board) === null ? toProjectBoard(project, board) : board;
  const claim = await readProjectClaim(config);

  // CI builds what it checked out.
  if (personId === undefined) {
    const commit = await findGitCommit();

    return { name, server: new BoardClient({ address, board: name, claim, commit, headers }) };
  }

  if (!isOwnLiveBoard(personId, name)) {
    return { name, server: new BoardClient({ address, board: name, claim, headers }) };
  }

  const liveBoard = await openLiveBoard({ address, config }, await findGitBranch());

  if (liveBoard.name !== name) {
    throw new Error(
      `${name} is your board of another branch. Switch to it, and leave out --board.`,
    );
  }

  return liveBoard;
}
