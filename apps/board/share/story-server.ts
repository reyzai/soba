import type { IncomingMessage, ServerResponse } from 'node:http';

import { findBoardOrigin } from '@soba/bridge/origins';

import { BUILDS_PATH } from '#src/builds-path.ts';

import type { SettingsFolder } from './settings-folder.ts';
import type { Storybook } from './storybook.ts';

import { answerEmpty, sendFile } from './send-file.ts';
import { SETTINGS_FOLDER_PATH } from './settings-folder.ts';

const FORBIDDEN = 403;
const NOT_FOUND = 404;
const OK = 200;

// The board reads the lists of a Storybook, and only the hostname of the pages has the rest.
const LIST_FILE = /^\/(?:flows|index)\.json(?:$|\?)/u;

// Another name can lead to this computer too, from a page of somebody else.
const LOCAL_HOST = /^(?:pages\.)?localhost(?::\d+)?$/u;

/*
 * The built Storybooks of this computer, for a server on it. The pages have the hostname `pages.localhost`,
 * so the browser can give them a process of their own.
 */
export class StoryServer {
  readonly #boards = new Set<ServerResponse>();
  readonly #settingsFolder: SettingsFolder;
  // The folder of each build, by its prefix.
  readonly #storybooks = new Map<string, string>();

  // Takes the folder of the settings.
  public constructor(folder: string) {
    this.#settingsFolder = { folder };
  }

  // Serves the build from now on, and tells it to each open board.
  public show({ folder, prefix }: Storybook): void {
    this.#storybooks.set(prefix, folder);

    for (const board of this.#boards) {
      board.write(`data: ${prefix}\n\n`);
    }
  }

  // Calls `serveBoard` for each address that belongs to the board itself.
  public answer(request: IncomingMessage, response: ServerResponse, serveBoard: () => void): void {
    const { headers, url = '/' } = request;
    const { host = '' } = headers;

    if (!LOCAL_HOST.test(host)) {
      answerEmpty(response, FORBIDDEN);

      return;
    }

    const boardOrigin = findBoardOrigin(`http://${host}`);
    const isForPages = boardOrigin !== undefined;
    const [, prefix = '', file = ''] = /^\/(?<prefix>[^/?]*)(?<file>.*)$/u.exec(url) ?? [];
    const folder = this.#storybooks.get(prefix);

    // The Worker of a team sends the same. A website can open an address of this computer in a frame too.
    response.setHeader('content-security-policy', `frame-ancestors ${boardOrigin ?? "'none'"}`);

    if (folder !== undefined && (isForPages || LIST_FILE.test(file))) {
      // An origin that asks for it gets a process of its own, also beside a board of the same site.
      response.setHeader('Origin-Agent-Cluster', '?1');
      sendFile(request, response, { file, folder });
    } else if (isForPages) {
      answerEmpty(response, NOT_FOUND);
    } else if (url === BUILDS_PATH) {
      this.#addBoard(response);
    } else if (url === SETTINGS_FOLDER_PATH) {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(this.#settingsFolder));
    } else {
      serveBoard();
    }
  }

  #addBoard(response: ServerResponse): void {
    response.writeHead(OK, { 'cache-control': 'no-store', 'content-type': 'text/event-stream' });
    response.flushHeaders();

    this.#boards.add(response);

    response.on('close', () => {
      this.#boards.delete(response);
    });
  }
}
