import type { Server } from 'node:http';

import { findBoardOrigin } from '@soba/bridge/origins';
import { createServer } from 'node:http';
import path from 'node:path';

import { listenOnFreePort } from '#share/listen-on-free-port.ts';
import { answerEmpty, sendFile } from '#share/send-file.ts';

const FORBIDDEN = 403;
const NOT_FOUND = 404;

// Another name can lead to this computer too, from a page of somebody else.
const PAGES_HOST = /^pages\.localhost:\d+$/u;

// Serves builds to the browser of a comparison, where no board of this computer runs.
export class BuildServer implements AsyncDisposable {
  // The address that a board of this computer would have.
  public readonly address: string;
  readonly #folders: Map<string, string>;
  readonly #server: Server;

  private constructor(server: Server, port: number, folders: Map<string, string>) {
    this.address = `http://localhost:${port}`;
    this.#folders = folders;
    this.#server = server;
  }

  public static async start(): Promise<BuildServer> {
    const folders = new Map<string, string>();

    const server = createServer((request, response) => {
      const { headers, url = '/' } = request;
      const { host = '' } = headers;
      const [, name = '', file = ''] = /^\/(?<name>[^/?]*)(?<file>.*)$/u.exec(url) ?? [];
      const folder = folders.get(name);

      if (!PAGES_HOST.test(host)) {
        answerEmpty(response, FORBIDDEN);
      } else if (folder === undefined) {
        answerEmpty(response, NOT_FOUND);
      } else {
        response.setHeader(
          'content-security-policy',
          `frame-ancestors ${findBoardOrigin(`http://${host}`) ?? "'none'"}`,
        );

        response.setHeader('Origin-Agent-Cluster', '?1');
        sendFile(request, response, { file, folder });
      }
    });

    return new BuildServer(server, await listenOnFreePort(server), folders);
  }

  // Answers the path of the build.
  public readonly serveBuild = (prefix: string, folder: string): string => {
    const name = `${prefix}~${path.basename(folder)}`;

    this.#folders.set(name, folder);

    return `/${name}`;
  };

  public async [Symbol.asyncDispose](): Promise<void> {
    const untilClosed = Promise.withResolvers<null>();

    this.#server.close(() => {
      untilClosed.resolve(null);
    });

    this.#server.closeAllConnections();
    await untilClosed.promise;
  }
}
