import type { IncomingMessage, Server } from 'node:http';
import type { Socket } from 'node:net';

import { createServerAdapter } from '@whatwg-node/server';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { generate } from 'selfsigned';

import { listenOnFreePort } from '#share/listen-on-free-port.ts';

import type { CloudflareAccount } from './cloudflare-account.fixture.ts';

import { AccessTeam } from './access-team.fixture.ts';

const API_HOST = 'api.cloudflare.com';
const DNS_NAME = 2;
const FOUND = 302;
const NOT_FOUND = 404;
const UNAUTHORIZED = 401;

const NAMES = [
  API_HOST,
  '*.cloudflareaccess.com',
  'design.example.com',
  '*.design.example.com',
  'other.example.org',
  '*.other.example.org',
];

type HostAnswer = (request: Request) => Promise<Response> | Response;

interface Certificate {
  readonly cert: string;
  readonly file: string;
  readonly folder: string;
  readonly key: string;
}

async function createCertificate(): Promise<Certificate> {
  const { cert, private: key } = await generate([{ name: 'commonName', value: 'soba-test' }], {
    algorithm: 'sha256',
    extensions: [
      { altNames: NAMES.map((value) => ({ type: DNS_NAME, value })), name: 'subjectAltName' },
    ],
  });

  // A program reads a certificate that it trusts from a file.
  const folder = await mkdtemp(path.join(tmpdir(), 'soba-certificate-'));
  const file = path.join(folder, 'cert.pem');

  await writeFile(file, cert);

  return { cert, file, folder, key };
}

/*
 * The internet of a test, as a proxy. It holds the API of Cloudflare, the login of the team, and the hosts that the
 * account has. No request leaves this computer, also not one that a command should not send.
 */
export class CloudflareNetwork {
  // The hosts that a command asked for and that the test does not have.
  public readonly strangeHosts = new Set<string>();
  // The team of the account.
  public readonly team: AccessTeam;

  readonly #account: CloudflareAccount;
  readonly #certificate: Certificate;
  // Each open socket of the proxy, also below a tunnel.
  readonly #connections = new Set<Socket>();
  // The hosts that a test answers itself.
  readonly #hosts = new Map<string, HostAnswer>();
  readonly #proxy: Server;
  // It has no port. The proxy hands it the socket of each tunnel.
  readonly #secureServer: Server;
  #port = 0;

  private constructor(account: CloudflareAccount, certificate: Certificate, team: AccessTeam) {
    const { cert, key } = certificate;

    const { requestListener } = createServerAdapter<{ readonly req: IncomingMessage }>(
      async (request, { req }) => {
        const answer = await this.#answer(request);

        if (account.takeLostAnswer()) {
          req.socket.destroy();
        }

        return answer;
      },
    );

    this.#account = account;
    this.#certificate = certificate;
    this.#proxy = createServer();
    this.#secureServer = createSecureServer({ cert, key }, requestListener);
    this.team = team;
  }

  public static async start(account: CloudflareAccount): Promise<CloudflareNetwork> {
    const network = new CloudflareNetwork(
      account,
      await createCertificate(),
      await AccessTeam.create(account.teamDomain),
    );

    await network.#listen();

    return network;
  }

  // The variables that lead a program into this network.
  public get environment(): Record<
    'HTTPS_PROXY' | 'NODE_EXTRA_CA_CERTS' | 'NODE_USE_ENV_PROXY',
    string
  > {
    return {
      HTTPS_PROXY: `http://127.0.0.1:${this.#port}`,
      NODE_EXTRA_CA_CERTS: this.#certificate.file,
      NODE_USE_ENV_PROXY: '1',
    };
  }

  // Answers each request to the host in place of the account.
  public serveHost(host: string, answer: HostAnswer): void {
    this.#hosts.set(host, answer);
  }

  public async close(): Promise<void> {
    this.#proxy.close();

    // `closeAllConnections` knows no tunnel, and the server waits for each one.
    for (const connection of this.#connections) {
      connection.destroy();
    }

    await once(this.#proxy, 'close');
    await rm(this.#certificate.folder, { recursive: true });
  }

  async #listen(): Promise<void> {
    this.#proxy.on('connection', (connection: Socket) => {
      this.#connections.add(connection);
      // A program that stops can reset its connection.
      connection.on('error', () => undefined);

      connection.on('close', () => {
        this.#connections.delete(connection);
      });
    });

    this.#proxy.on('connect', ({ url = '' }: IncomingMessage, tunnel: Socket) => {
      const [host = ''] = url.split(':');

      if (this.#hasHost(host)) {
        tunnel.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        this.#secureServer.emit('connection', tunnel);
      } else {
        this.strangeHosts.add(host);
        tunnel.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
      }
    });

    this.#port = await listenOnFreePort(this.#proxy);
  }

  // A hostname without a Worker has no address, so nothing answers there.
  #hasHost(host: string): boolean {
    return (
      this.#hosts.has(host) ||
      host === API_HOST ||
      host === this.#account.teamDomain ||
      this.#account.domains.some(({ hostname }) => hostname === host)
    );
  }

  async #answer(request: Request): Promise<Response> {
    const { hostname, pathname } = new URL(request.url);
    const answer = this.#hosts.get(hostname);

    if (answer !== undefined) {
      return answer(request);
    }

    if (hostname === API_HOST) {
      return this.#account.answer(request);
    }

    if (hostname === this.#account.teamDomain) {
      return pathname === '/cdn-cgi/access/certs'
        ? this.team.publishKeys()
        : new Response(null, { status: NOT_FOUND });
    }

    return this.#askAccess(request, hostname);
  }

  // Access in front of a host of the account. Behind it, the Worker answers a stranger itself.
  async #askAccess(request: Request, hostname: string): Promise<Response> {
    const application = this.#account.findApplication(hostname);
    const { teamDomain } = this.#account;

    if (application === undefined) {
      return new Response('Unauthorized', { status: UNAUTHORIZED });
    }

    const location = `https://${teamDomain}/cdn-cgi/access/login/${hostname}`;

    if (request.headers.get('cf-access-metadata-request') !== 'true') {
      return new Response(null, { headers: { location }, status: FOUND });
    }

    const token = await this.team.signMetadata(hostname, application.aud);

    return new Response(null, {
      headers: { 'cf-access-metadata': token, location },
      status: FOUND,
    });
  }
}
