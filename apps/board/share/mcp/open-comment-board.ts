import type { Config } from '@soba/config';

import type { ConfigFile } from '#share/config-file.ts';

import { LOCAL_BOARD } from '#src/local-board.ts';

import type { CommentBoard } from './comment-board.ts';

import { hasThread } from './find-threads.ts';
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

async function hasOpenThread({ client }: CommentBoard): Promise<boolean> {
  const { threads } = await client.listThreads({ after: 0, status: 'open' });

  return threads.length > 0;
}

// Null when no board runs here, when it is not wanted, and when it is of a time before the local comments.
async function findLocalBoard(
  localPorts: readonly number[],
  configFile: ConfigFile,
  isWanted: (board: CommentBoard) => Promise<boolean>,
): Promise<CommentBoard | null> {
  try {
    const board = await openLocalBoard(localPorts, configFile);

    return (await isWanted(board)) ? board : null;
  } catch {
    return null;
  }
}

async function openTeamBoard(config: Config, name?: string): Promise<CommentBoard> {
  const server = await TeamServer.open(config);

  return server.openBoard(name);
}

// A team that nobody can ask, such as without a sign-in, can have it.
async function canTeamHaveThread(config: Config, threadId: number): Promise<boolean> {
  try {
    return await hasThread(await openTeamBoard(config), threadId);
  } catch {
    return true;
  }
}

// The board with this name. Without a name, the one of this computer when it has an open thread, or else the one of
// the team.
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
    name === undefined ? await findLocalBoard(localPorts, configFile, hasOpenThread) : null;

  return localBoard ?? openTeamBoard(config, name === TEAM_BOARD ? undefined : name);
}

// The board with this name. Without a name, the only board that has the thread, because two boards can have one with
// the same ID.
export async function openThreadBoard(
  threadId: number,
  name: string | undefined,
  localPorts: readonly number[],
): Promise<CommentBoard> {
  const configFile = await readNewerConfig();
  const { config } = configFile;

  if (name !== undefined || config.server === undefined) {
    return openCommentBoard(name, localPorts);
  }

  const localBoard = await findLocalBoard(localPorts, configFile, async (board) =>
    hasThread(board, threadId),
  );

  if (localBoard === null) {
    return openTeamBoard(config);
  }

  if (await canTeamHaveThread(config, threadId)) {
    throw new Error(
      `This computer has a thread ${threadId}, and the board of the team can have another one with this ID. Give the board that list_comments named: "${LOCAL_BOARD}" or "${TEAM_BOARD}".`,
    );
  }

  return localBoard;
}
