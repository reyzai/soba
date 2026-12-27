import type { ProxyServer } from 'httpxy';
import type { ClientRequest, IncomingHttpHeaders } from 'node:http';

import { createProxyServer } from 'httpxy';

import { PEOPLE } from './people.ts';

function findPersonId({ host = '' }: IncomingHttpHeaders): string | undefined {
  return PEOPLE.find(({ id }) => new RegExp(`^(?:pages\\.)?${id}\\.localhost:`, 'u').test(host))
    ?.id;
}

interface SignInProxyOptions {
  readonly port: number;
  // The token of each person, by their ID.
  readonly tokens: ReadonlyMap<string, string>;
  readonly workerAddress: string;
}

/*
 * What Cloudflare Access does in front of the Worker. A cookie belongs to a hostname and not to a
 * tab, so each person has a hostname: `alice.localhost` is Alice, and two tabs are two people. The
 * Worker has the hostname `localhost` and never sees those of the people.
 *
 * It listens on the loopback interface alone, so no other computer reaches the signed-in people.
 */
export async function startSignInProxy({
  port,
  tokens,
  workerAddress,
}: SignInProxyOptions): Promise<ProxyServer> {
  const proxy = createProxyServer({ target: workerAddress, ws: true });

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

  // The Worker is away while it starts again. The client then connects again.
  proxy.on('error', (_error, _request, response) => {
    response?.destroy();
  });

  const listening = Promise.withResolvers<undefined>();

  proxy.listen(port, '127.0.0.1', () => {
    listening.resolve(undefined);
  });

  await listening.promise;

  return proxy;
}
