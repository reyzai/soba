import type { ConfigFile } from '#share/config-file.ts';

import { LOCAL_BOARD } from '#src/local-board.ts';

import type { StateBoard } from './state-board.ts';

import { LocalBoard } from './local-board.ts';
import { TEAM_BOARD } from './open-comment-board.ts';
import { TeamServer } from './team-server.ts';

// The board of this computer, or one of the server by its name.
export async function openStateBoard(
  name: string | undefined,
  localPorts: readonly number[],
  configFile: ConfigFile,
): Promise<StateBoard> {
  if (name === undefined || name === LOCAL_BOARD) {
    return LocalBoard.open(localPorts, configFile);
  }

  const server = await TeamServer.open(configFile.config);

  return server.openStateBoard(name === TEAM_BOARD ? undefined : name);
}
