import type { Server } from 'node:net';

import { once } from 'node:events';
import { z } from 'zod';

// A server that listens on a socket file has a path in place of this.
const TCP_ADDRESS = z.object({ port: z.number() });

// Lets this computer alone reach the server, and answers the port that the system picked.
export async function listenOnFreePort(server: Server): Promise<number> {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  return TCP_ADDRESS.parse(server.address()).port;
}
