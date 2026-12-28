import type { JWTPayload } from 'jose';

import { startKeyServer } from './key-server.ts';
import { startLocalWorker } from './local-worker.ts';
import { PEOPLE } from './people.ts';
import { startSignInProxy } from './sign-in-proxy.ts';
import { createTokenSigner } from './token-signer.ts';

const AUDIENCE = 'local-audience';

interface LocalServerOptions {
  readonly client: string;
  // The system picks a free one in place of 0.
  readonly port: number;
  readonly store: string;
}

export interface LocalServer {
  // The address where a tool uses a token of its own.
  readonly address: string;
  readonly close: () => Promise<void>;
  readonly signToken: (claims: JWTPayload) => Promise<string>;
}

/*
 * The real Worker behind a sign-in, on this computer. A deployed Worker takes none of these tokens:
 * it asks for another audience and another issuer, and it reads the keys of a real team domain.
 */
export async function startLocalServer({
  client,
  port,
  store,
}: LocalServerOptions): Promise<LocalServer> {
  // What runs already ends when a later step fails. Wrangler would go on without this process.
  await using started = new AsyncDisposableStack();
  const signer = await createTokenSigner(AUDIENCE);

  const keyServer = started.adopt(await startKeyServer(signer.publicKeys), ({ close }) => {
    close();
  });

  async function signToken(claims: JWTPayload): Promise<string> {
    return signer.signToken(keyServer.address, claims);
  }

  const tokens = await Promise.all(
    PEOPLE.map(
      async ({ email, id, name }) =>
        [id, await signToken({ custom: { name }, email, sub: id })] as const,
    ),
  );

  const proxy = started.adopt(
    await startSignInProxy({ port, tokens: new Map(tokens) }),
    ({ close }) => {
      close();
    },
  );

  const worker = started.adopt(
    await startLocalWorker({
      client,
      store,
      vars: {
        ACCESS_AUDIENCE: AUDIENCE,
        ACCESS_TEAM_DOMAIN: keyServer.address,
        BOARD_ORIGIN: proxy.address,
      },
    }),
    async ({ close }) => close(),
  );

  proxy.setWorkerAddress(worker.address);

  const running = started.move();

  return {
    address: proxy.address,
    close: async () => running.disposeAsync(),
    signToken,
  };
}
