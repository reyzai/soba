import type { Server } from 'node:net';

import { once } from 'node:events';
import { z } from 'zod';

// A server that listens on a socket file has a path in place of this.
const TCP_ADDRESS = z.object({ port: z.number() });

const PORT_IN_USE = z.object({ cause: z.object({ code: z.literal('EADDRINUSE') }) });

async function listen(server: Server, port: number, host: string): Promise<number> {
  try {
    server.listen(port, host);
    await once(server, 'listening');
  } catch (error) {
    throw new Error(`Soba cannot listen on ${host}:${port}.`, { cause: error });
  }

  return TCP_ADDRESS.parse(server.address()).port;
}

// Lets this computer alone reach the server, and answers its port. The system picks one in place of 0.
export async function listenOnPort(server: Server, port: number): Promise<number> {
  return listen(server, port, '127.0.0.1');
}

export async function listenOnFreePort(server: Server): Promise<number> {
  return listenOnPort(server, 0);
}

// Another branch's board can hold the port. The server then takes the next one, so two run side by side.
export async function listenOnNextPort(server: Server, port: number): Promise<number> {
  try {
    return await listen(server, port, 'localhost');
  } catch (error) {
    if (PORT_IN_USE.safeParse(error).success) {
      return listenOnNextPort(server, port + 1);
    }

    throw error;
  }
}
