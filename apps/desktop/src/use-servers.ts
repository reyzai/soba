import { startTransition, useState } from 'react';

import type { Server } from './shell.gen.ts';

import { moveServer, readStart, removeServer, renameServer } from './shell.ts';

interface ServersState {
  readonly move: (server: Server, place: number) => void;
  /** Reads the list of the app again, and gives it back too. */
  readonly readServers: () => Promise<readonly Server[]>;
  /** Answers with `false` when the server is still in the list. */
  readonly remove: (server: Server) => Promise<boolean>;
  /** Answers with `false` when the app cannot save the name. */
  readonly rename: (server: Server, name: string) => Promise<boolean>;
  readonly servers: readonly Server[];
}

/** Gives a list a server at another place. The server can be in the list already. */
export function moveInList(
  servers: readonly Server[],
  server: Server,
  place: number,
): readonly Server[] {
  return servers.filter(({ address }) => address !== server.address).toSpliced(place, 0, server);
}

export function useServers(first: readonly Server[]): ServersState {
  const [servers, setServers] = useState(first);

  async function readServers(): Promise<readonly Server[]> {
    const { servers: current } = await readStart();

    setServers(current);

    return current;
  }

  return {
    move: (server, place) => {
      setServers((current) => moveInList(current, server, place));

      startTransition(async () => {
        await moveServer(server, place);
        await readServers();
      });
    },
    readServers,
    remove: async (server) => {
      const isRemoved = await removeServer(server);

      await readServers();

      return isRemoved;
    },
    rename: async (server, name) => {
      const isRenamed = await renameServer(server, name);

      await readServers();

      return isRenamed;
    },
    servers,
  };
}
