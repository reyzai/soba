import type { ConfigFile } from '#share/config-file.ts';

import { LOCAL_BOARD } from '#src/local-board.ts';

import type { CommentBoard } from './comment-board.ts';

import { LocalBoard } from './local-board.ts';
import { readNewerConfig } from './read-newer-config.ts';
import { TeamServer } from './team-server.ts';

// Stands for the board that the server has for this git branch. The name of a board has a colon, so no board has
// this one.
export const TEAM_BOARD = 'team';

async function openLocalBoard(
  localPorts: readonly number[],
  configFile: ConfigFile,
): Promise<CommentBoard> {
  const board = await LocalBoard.open(localPorts, configFile);

  return board.toCommentBoard();
}

// Null when no board runs here, when it has no comment, and when it is of a time before the local comments.
async function findCommentedLocalBoard(
  localPorts: readonly number[],
  configFile: ConfigFile,
): Promise<CommentBoard | null> {
  try {
    const board = await openLocalBoard(localPorts, configFile);
    const { threads } = await board.client.listThreads({ after: 0 });

    return threads.length === 0 ? null : board;
  } catch {
    return null;
  }
}

// The board with this name. Without a name, the one of this computer when somebody commented on it, or else the one
// of the team.
export async function openCommentBoard(
  name: string | undefined,
  localPorts: readonly number[],
): Promise<CommentBoard> {
  const configFile = await readNewerConfig();
  const { config } = configFile;

  if (name === LOCAL_BOARD || (name === undefined && config.server === undefined)) {
    return openLocalBoard(localPorts, configFile);
  }

  const localBoard =
    name === undefined ? await findCommentedLocalBoard(localPorts, configFile) : null;

  if (localBoard !== null) {
    return localBoard;
  }

  const server = await TeamServer.open(config);

  return server.openBoard(name === TEAM_BOARD ? undefined : name);
}
