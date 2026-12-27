import { createServer } from 'node:http';

import { listenOnFreePort } from '#share/listen-on-free-port.ts';

export interface KeyServer {
  readonly address: string;
  readonly close: () => void;
}

// The team domain of Access, on this computer. The Worker reads the public keys there.
export async function startKeyServer(publicKeys: string): Promise<KeyServer> {
  const server = createServer((_request, response) => {
    response.setHeader('content-type', 'application/json').end(publicKeys);
  });

  return {
    address: `http://localhost:${await listenOnFreePort(server)}`,
    close: () => {
      server.close();
    },
  };
}
