import type {
  ClientRequest,
  IncomingHttpHeaders,
  IncomingMessage,
  ServerResponse,
} from 'node:http';

import { createProxyServer } from 'httpxy';
import { createServer } from 'node:http';
import { Socket } from 'node:net';
import { callbackify } from 'node:util';

import { listenOnPort } from '#share/listen-on-free-port.ts';

import { PEOPLE } from './people.ts';

function findPersonId({ host = '' }: IncomingHttpHeaders): string | undefined {
  return PEOPLE.find(({ id }) => new RegExp(`^(?:pages\\.)?${id}\\.localhost:`, 'u').test(host))
    ?.id;
}

interface SignInProxyOptions {
  // The system picks a free one in place of 0.
  readonly port: number;
  // The token of each person, by their ID.
  readonly tokens: ReadonlyMap<string, string>;
}

export interface SignInProxy {
  readonly address: string;
  readonly close: () => void;
  // The Worker starts with the address of the proxy, so it comes after the proxy.
  readonly setWorkerAddress: (workerAddress: string) => void;
}

/*
 * What Cloudflare Access does in front of the Worker. A cookie belongs to a hostname and not to a
 * tab, so each person has a hostname: `alice.localhost` is Alice, and two tabs are two people. The
 * Worker has the hostname `localhost` and never sees those of the people.
 *
 * It listens on the loopback interface alone, so no other computer reaches the signed-in people.
 */
export async function startSignInProxy({ port, tokens }: SignInProxyOptions): Promise<SignInProxy> {
  const proxy = createProxyServer();

  // A request to another hostname goes on as it is, so a tool brings a token of its own.
  function signIn(toWorker: ClientRequest, { headers }: { headers: IncomingHttpHeaders }): void {
    const id = findPersonId(headers);

    if (id === undefined) {
      return;
    }

    toWorker.setHeader('cf-access-jwt-assertion', tokens.get(id) ?? '');
    toWorker.setHeader('host', headers.host?.replace(`${id}.`, '') ?? '');

    // Any other origin stays another origin, so the Worker refuses it as it does in production.
    if (headers.origin !== undefined) {
      toWorker.setHeader('origin', headers.origin.replace(`${id}.localhost:`, 'localhost:'));
    }
  }

  proxy.on('proxyReq', signIn);
  proxy.on('proxyReqWs', signIn);

  // The Worker names its own hostname in the headers that open the pages to the board.
  proxy.on('proxyRes', ({ headers: answered }, { headers: asked }) => {
    const id = findPersonId(asked);

    for (const name of ['access-control-allow-origin', 'content-security-policy'] as const) {
      const value = answered[name];

      if (id !== undefined && value !== undefined) {
        answered[name] = String(value).replaceAll('//localhost:', `//${id}.localhost:`);
      }
    }
  });

  // The Worker is away while it starts. The client then connects again.
  proxy.on('error', (_error, _request, response) => {
    response?.destroy();
  });

  const forward = callbackify(async (request: IncomingMessage, response: ServerResponse) =>
    proxy.web(request, response),
  );

  const forwardUpgrade = callbackify(
    async (request: IncomingMessage, socket: Socket, head: Buffer) =>
      proxy.ws(request, socket, {}, head),
  );

  const server = createServer((request, response) => {
    if (proxy.options.target === undefined) {
      response.destroy();
    } else {
      forward(request, response, () => undefined);
    }
  });

  server.on('upgrade', (request, socket, head) => {
    // Node types the socket as any stream. That of a server on a port is a `Socket`.
    if (proxy.options.target !== undefined && socket instanceof Socket) {
      forwardUpgrade(request, socket, head, () => undefined);
    } else {
      socket.destroy();
    }
  });

  return {
    address: `http://localhost:${await listenOnPort(server, port)}`,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
    setWorkerAddress: (workerAddress) => {
      proxy.options.target = workerAddress;
    },
  };
}
