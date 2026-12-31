import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import type { TestHarness } from 'wrangler';

import { createServerAdapter } from '@whatwg-node/server';
import { proxyUpgrade } from 'httpxy';
import { once } from 'node:events';
import { createServer } from 'node:http';
import path from 'node:path';
import { callbackify } from 'node:util';

import { createTokenSigner } from '#dev/token-signer.ts';
import { listenOnFreePort } from '#share/listen-on-free-port.ts';

const KEYS_PATH = '/cdn-cgi/access/certs';
const SERVER_PATH = '/api/server';
const FOUND = 302;

// The ID that Access gives the person.
export const PERSON_ID = '7335d417-61da-459d-899c-0a01c76a2f94';

export const SERVICE_TOKEN = {
  CF_ACCESS_CLIENT_ID: 'ci.access',
  CF_ACCESS_CLIENT_SECRET: 'secret-of-the-service-token',
};

// Answers in place of the Worker, or nothing to let the upload through.
type UploadHook = (request: Request) => Promise<Response | undefined> | Response | undefined;

type Worker = Pick<TestHarness, 'fetch' | 'listen'>;

type WorkerResponse = Awaited<ReturnType<Worker['fetch']>>;

interface PageRequest {
  readonly body?: object;
  readonly headers?: Readonly<Record<string, string>>;
  readonly method?: string;
}

interface AccessEdgeOptions {
  readonly address: string;
  readonly ciToken: string;
  readonly personToken: string;
  readonly publicKeys: string;
  readonly server: Server;
  readonly teammateToken: string;
  readonly worker: Promise<Worker>;
}

/*
 * What Cloudflare Access does in front of the Worker: it serves the public keys, checks the sign-in
 * of a request, and hands the Worker a signed token. It also notes what reached the Worker.
 */
export class AccessEdge {
  public readonly address: string;
  // The address of each request to the Worker, in order.
  public readonly addresses: string[] = [];
  public readonly personToken: string;
  // The token of another person of the team.
  public readonly teammateToken: string;
  // The IDs of the versions that the Worker published, in order.
  public readonly published: string[] = [];
  // The hashes of the uploads that reached the Worker, in order.
  public readonly uploads: string[] = [];

  // The release of the server, in place of the one of this repository.
  public otherVersion: string | undefined;

  // The Worker from before a share could hear of the new texts.
  public isWorkerOlder = false;

  readonly #ciToken: string;
  readonly #openSockets = new Set<Duplex>();
  readonly #publicKeys: string;
  readonly #server: Server;
  readonly #worker: Promise<Worker>;
  #uploadHook: UploadHook | undefined;

  private constructor(options: AccessEdgeOptions) {
    this.address = options.address;
    this.personToken = options.personToken;
    this.#ciToken = options.ciToken;
    this.#publicKeys = options.publicKeys;
    this.#server = options.server;
    this.teammateToken = options.teammateToken;
    this.#worker = options.worker;
  }

  // The Worker reads the keys from the edge, so it starts with the address of the edge.
  public static async start(
    startWorker: (address: string) => Promise<Worker>,
  ): Promise<AccessEdge> {
    const server = createServer();
    const address = `http://localhost:${await listenOnFreePort(server)}`;
    const { publicKeys, signToken } = await createTokenSigner('test-audience');

    const edge = new AccessEdge({
      address,
      ciToken: await signToken(address, {
        common_name: SERVICE_TOKEN.CF_ACCESS_CLIENT_ID,
        sub: '',
      }),
      publicKeys,
      personToken: await signToken(address, { email: 'alice@example.com', sub: PERSON_ID }),
      server,
      teammateToken: await signToken(address, {
        email: 'bob@example.com',
        sub: 'c0a8f3de-1f43-4d3c-9f1e-5c2f6f0f7b11',
      }),
      worker: startWorker(address),
    });

    const { requestListener } = createServerAdapter(async (request: Request) =>
      edge.#answer(request),
    );

    server.on('request', requestListener);

    const forwardUpgrade = callbackify(
      async (request: IncomingMessage, socket: Duplex, head: Buffer) =>
        edge.#forwardUpgrade(request, socket, head),
    );

    server.on('upgrade', (request, socket, head) => {
      forwardUpgrade(request, socket, head, () => undefined);
    });

    await edge.#worker;

    return edge;
  }

  public onUpload(hook: UploadHook | undefined): void {
    this.#uploadHook = hook;
  }

  // Breaks each open socket, as a lost network does.
  public closeSockets(): void {
    for (const socket of this.#openSockets) {
      socket.destroy();
    }
  }

  public async readStory(file: string): Promise<string> {
    const { host } = new URL(this.address);
    const request = new Request(`http://pages.${host}${file}`);
    // Not every system finds a name under `localhost`, so this request takes no way over the network.
    const response = await this.#forward(request, this.personToken);

    return response.text();
  }

  // A request of the board's own page, which the person has open.
  public async sendFromPage(
    pathname: string,
    { body, headers, method = 'GET' }: PageRequest = {},
  ): Promise<WorkerResponse> {
    const worker = await this.#worker;

    return worker.fetch(`${this.address}${pathname}`, {
      body: body === undefined ? null : JSON.stringify(body),
      headers: {
        'cf-access-jwt-assertion': this.personToken,
        'content-type': 'application/json',
        origin: this.address,
        'sec-fetch-site': 'same-origin',
        ...headers,
      },
      method,
    });
  }

  public async listBoards(): Promise<string> {
    const response = await this.#forward(
      new Request(`${this.address}/api/boards`),
      this.personToken,
    );

    return response.text();
  }

  public async close(): Promise<void> {
    this.closeSockets();
    this.#server.closeAllConnections();
    this.#server.close();
    await once(this.#server, 'close');
  }

  async #answer(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === KEYS_PATH) {
      return new Response(this.#publicKeys, { headers: { 'content-type': 'application/json' } });
    }

    if (this.isWorkerOlder && pathname === SERVER_PATH) {
      return Response.json({ defaultProject: null, name: 'Acme', version: '0.1.0' });
    }

    const token = this.#findToken(request);

    if (token === undefined) {
      return new Response(null, {
        headers: { location: '/cdn-cgi/access/login' },
        status: FOUND,
      });
    }

    if (this.otherVersion !== undefined && pathname === SERVER_PATH) {
      return Response.json({ defaultProject: null, name: 'Acme', version: this.otherVersion });
    }

    if (request.method !== 'PUT') {
      return this.#forward(request, token);
    }

    const answer = await this.#uploadHook?.(request);

    if (answer !== undefined) {
      return answer;
    }

    this.uploads.push(path.basename(pathname));

    return this.#forward(request, token);
  }

  async #forwardUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    if (request.headers['cf-access-token'] !== this.personToken) {
      socket.destroy();

      return;
    }

    const worker = await this.#worker;
    const { url } = await worker.listen();

    this.#openSockets.add(socket);

    socket.on('close', () => {
      this.#openSockets.delete(socket);
    });

    await proxyUpgrade(url.href, request, socket, head, {
      headers: { 'cf-access-jwt-assertion': this.personToken },
    });
  }

  #findToken({ headers }: Request): string | undefined {
    if (headers.get('cf-access-token') === this.personToken) {
      return this.personToken;
    }

    const isCi =
      headers.get('cf-access-client-id') === SERVICE_TOKEN.CF_ACCESS_CLIENT_ID &&
      headers.get('cf-access-client-secret') === SERVICE_TOKEN.CF_ACCESS_CLIENT_SECRET;

    return isCi ? this.#ciToken : undefined;
  }

  async #forward(request: Request, token: string): Promise<Response> {
    const { pathname } = new URL(request.url);
    const worker = await this.#worker;

    this.addresses.push(request.url);

    // The Worker sees the hostname that the client asked for.
    const response = await worker.fetch(request.url, {
      body: request.method === 'GET' ? null : await request.arrayBuffer(),
      // The answer passes through as it is, so it must come without a compression to undo.
      headers: {
        'accept-encoding': 'identity',
        'cf-access-jwt-assertion': token,
        'content-type': request.headers.get('content-type') ?? '',
      },
      method: request.method,
    });

    if (response.ok && pathname.endsWith('/publish')) {
      this.published.push(path.basename(path.dirname(pathname)));
    }

    const body = await response.arrayBuffer();

    return new Response(body.byteLength === 0 ? null : body, {
      headers: [...response.headers],
      status: response.status,
    });
  }
}
