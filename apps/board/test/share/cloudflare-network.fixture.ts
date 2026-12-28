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
const DNS_HOST = 'cloudflare-dns.com';
// Where Cloudflare answers for each host of the account.
const EDGE_ADDRESS = '192.0.2.10';
const A_RECORD = 1;
const NAME_ERROR = 3;
const DNS_NAME = 2;
const FOUND = 302;
const NOT_FOUND = 404;
const UNAUTHORIZED = 401;

const NAMES = [
  API_HOST,
  DNS_HOST,
  '*.cloudflareaccess.com',
  'design.example.com',
  '*.design.example.com',
  'other.example.org',
  '*.other.example.org',
];

type HostAnswer = (request: Request) => Promise<Response> | Response;

interface Certificate {
  readonly cert: string;
  readonly key: string;
}

interface Certificates {
  // Of another website. A program trusts it, but not for a host of the account.
  readonly foreign: Certificate;
  readonly folder: string;
  readonly own: Certificate;
}

// The first name is that of the issuer too, so two certificates in one file stay apart.
async function createCertificate(names: readonly string[]): Promise<Certificate> {
  const { cert, private: key } = await generate([{ name: 'commonName', value: names[0] }], {
    algorithm: 'sha256',
    extensions: [
      { altNames: names.map((value) => ({ type: DNS_NAME, value })), name: 'subjectAltName' },
    ],
  });

  return { cert, key };
}

// A program reads the certificates that it trusts from a file.
function toTrustedFile(folder: string): string {
  return path.join(folder, 'certificates.pem');
}

async function createCertificates(): Promise<Certificates> {
  const [own, foreign] = await Promise.all([
    createCertificate(NAMES),
    createCertificate(['website.example.net']),
  ]);

  const folder = await mkdtemp(path.join(tmpdir(), 'soba-certificate-'));

  await writeFile(toTrustedFile(folder), `${own.cert}\n${foreign.cert}`);

  return { folder, foreign, own };
}

/*
 * The internet of a test, as a proxy. It holds the API of Cloudflare, the login of the team, and the hosts that the
 * account has. No request leaves this computer, also not one that a command should not send.
 */
export class CloudflareNetwork {
  // Whether the DNS of this computer still names another server for the hosts of the account.
  public hasOldAddresses = false;
  // How many connections to the hosts of the account get another certificate, before their own one is there.
  public missingCertificates = 0;
  // How many connections by the name of a host reach another website, which has a certificate for it.
  public otherWebsites = 0;
  // The hosts that a command asked for and that the test does not have.
  public readonly strangeHosts = new Set<string>();
  // The team of the account.
  public readonly team: AccessTeam;

  readonly #account: CloudflareAccount;
  readonly #certificates: Certificates;
  // Each open socket of the proxy, also below a tunnel.
  readonly #connections = new Set<Socket>();
  // The hosts that a test answers itself.
  readonly #hosts = new Map<string, HostAnswer>();
  // The accounts that other tokens belong to.
  readonly #otherAccounts: CloudflareAccount[] = [];
  readonly #proxy: Server;
  // Neither has a port. The proxy hands them the socket of each tunnel.
  readonly #secureServer: Server;
  // It answers as the account does, but with the certificate of another website.
  readonly #foreignServer: Server;
  readonly #otherWebsite: Server;
  #port = 0;

  private constructor(account: CloudflareAccount, certificates: Certificates, team: AccessTeam) {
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
    this.#certificates = certificates;
    this.#foreignServer = createSecureServer(certificates.foreign, requestListener);

    this.#otherWebsite = createSecureServer(certificates.own, (_request, response) => {
      response.setHeader('connection', 'close').end('Another website');
    });

    this.#proxy = createServer();
    this.#secureServer = createSecureServer(certificates.own, requestListener);
    this.team = team;
  }

  public static async start(account: CloudflareAccount): Promise<CloudflareNetwork> {
    const network = new CloudflareNetwork(
      account,
      await createCertificates(),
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
      NODE_EXTRA_CA_CERTS: toTrustedFile(this.#certificates.folder),
      NODE_USE_ENV_PROXY: '1',
    };
  }

  // Answers each request to the host in place of the account.
  public serveHost(host: string, answer: HostAnswer): void {
    this.#hosts.set(host, answer);
  }

  public addAccount(account: CloudflareAccount): void {
    this.#otherAccounts.push(account);
  }

  public async close(): Promise<void> {
    this.#proxy.close();

    // `closeAllConnections` knows no tunnel, and the server waits for each one.
    for (const connection of this.#connections) {
      connection.destroy();
    }

    await once(this.#proxy, 'close');
    await rm(this.#certificates.folder, { recursive: true });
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
        this.#findServer(host).emit('connection', tunnel);
      } else {
        this.strangeHosts.add(host);
        tunnel.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
      }
    });

    this.#port = await listenOnFreePort(this.#proxy);
  }

  #isAttached(host: string): boolean {
    return this.#account.domains.some(({ hostname }) => hostname === host);
  }

  // A hostname without a Worker has no address, so nothing answers there.
  #hasHost(host: string): boolean {
    return (
      this.#hosts.has(host) ||
      host === API_HOST ||
      host === DNS_HOST ||
      host === EDGE_ADDRESS ||
      host === this.#account.teamDomain ||
      this.#isAttached(host)
    );
  }

  #findServer(host: string): Server {
    if (host !== EDGE_ADDRESS && !this.#isAttached(host)) {
      return this.#secureServer;
    }

    if (this.missingCertificates > 0) {
      this.missingCertificates -= 1;

      return this.#foreignServer;
    }

    if (this.otherWebsites > 0 && host !== EDGE_ADDRESS) {
      this.otherWebsites -= 1;

      return this.#otherWebsite;
    }

    return this.hasOldAddresses && host !== EDGE_ADDRESS ? this.#foreignServer : this.#secureServer;
  }

  #answerDns(host: string): Response {
    return Response.json(
      this.#isAttached(host)
        ? { Answer: [{ TTL: 300, data: EDGE_ADDRESS, name: host, type: A_RECORD }], Status: 0 }
        : { Status: NAME_ERROR },
    );
  }

  async #answerApi(request: Request): Promise<Response> {
    const authorization = request.headers.get('authorization');

    const account = this.#otherAccounts.find(({ token }) => authorization === `Bearer ${token}`);

    return (account ?? this.#account).answer(request);
  }

  async #answer(request: Request): Promise<Response> {
    const { hostname, pathname, searchParams } = new URL(request.url);
    const answer = this.#hosts.get(hostname);

    if (answer !== undefined) {
      return answer(request);
    }

    if (hostname === API_HOST) {
      return this.#answerApi(request);
    }

    if (hostname === DNS_HOST) {
      return this.#answerDns(searchParams.get('name') ?? '');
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
