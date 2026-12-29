import { z } from 'zod';

import { toVersionPath } from '#server/version-path.ts';
import { STORYBOOKS, STORYBOOKS_FILE } from '#share/storybooks-file.ts';

import type { Connection } from './room-state.ts';
import type { BoardVersion, Stories, StoriesProblem } from './screens.ts';
import type { WatchStories } from './use-stories.ts';

import { isFirstBoard } from './boards.ts';
import { room } from './room.ts';
import { PAGES_ORIGIN, readAllStories, readJson, readProblem } from './screens.ts';

interface BoardBuild extends BoardVersion {
  readonly build: number;
}

export async function readVersionStories({ build, ...version }: BoardBuild): Promise<Stories> {
  const address = `${PAGES_ORIGIN}${toVersionPath(version.board, version.version)}`;
  const { prefixes } = await readJson(`${address}/${STORYBOOKS_FILE}`, STORYBOOKS);

  const stories = await readAllStories(
    prefixes.map((prefix) => ({
      build,
      listsUrl: `${address}/${prefix}`,
      pagesUrl: `${address}/${prefix}`,
      prefix,
    })),
  );

  return { ...stories, version };
}

// A browser does not say why a connection did not open, so a request asks the server.
async function readConnectionProblem(connection: Connection): Promise<StoriesProblem> {
  if (connection === 'deleted' || connection === 'signed-out') {
    return connection;
  }

  try {
    await readJson('/api/boards', z.unknown());

    return 'unreachable';
  } catch (error) {
    return readProblem({ reason: error });
  }
}

async function readNoStories(board: string, connection: Connection): Promise<Stories> {
  // The server holds no version. The first board waits for its first one, and it opens without a link.
  // The link to any other board comes from a publish, so that board is gone.
  const emptyProblem = isFirstBoard(board) ? 'missing' : 'deleted';
  const problem = connection === 'open' ? emptyProblem : await readConnectionProblem(connection);

  return { flows: [], haveFlowsFailed: false, problem, screens: [], version: null };
}

// The room tells the version of the board, and each new one. It forgets the version while it has no
// connection, so the stories on the screen stay. A caller that read a version already gives its stories.
export function watchVersions(board: string, firstStories?: Stories): WatchStories {
  return (onRead) => {
    let build = 0;
    let shown = firstStories?.version?.version ?? null;

    if (firstStories !== undefined) {
      onRead(Promise.resolve(firstStories));
    }

    function readNewVersion(): void {
      const { connection, version } = room.state;

      if (version !== null && version !== shown) {
        build += 1;
        shown = version;
        onRead(readVersionStories({ board, build, version }));
      } else if (shown === null && connection !== 'alone') {
        onRead(readNoStories(board, connection));
      }
    }

    readNewVersion();

    return room.subscribe(readNewVersion);
  };
}
