import { startTransition, useState } from 'react';

import type { Server } from './shell.gen.ts';

import { moveServer, readStart, removeServer, renameServer } from './shell.ts';

interface ServersState {
  readonly move: (server: Server, place: number) => void;
  /** Reads the list of the app again, and gives it back too. */
  readonly readServers: () => Promise<readonly Server[]>;
  readonly remove: (server: Server) => void;
  readonly rename: (server: Server, name: string) => void;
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

  function change(changeServers: () => Promise<void>): void {
    startTransition(async () => {
      await changeServers();
      await readServers();
    });
  }

  return {
    move: (server, place) => {
      setServers((current) => moveInList(current, server, place));
      change(async () => moveServer(server, place));
    },
    readServers,
    remove: (server) => {
      change(async () => removeServer(server));
    },
    rename: (server, name) => {
      change(async () => renameServer(server, name));
    },
    servers,
  };
}
