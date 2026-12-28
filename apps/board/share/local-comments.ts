import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';

import { Hono } from 'hono';
import { userInfo } from 'node:os';
import { pipeline } from 'node:stream';

import type { ServerMessage } from '#server/board-messages.ts';
import type { Requester } from '#server/identity.ts';
import type { ThreadEnv } from '#server/thread-api.ts';

import { refuseOtherPages, requireJson } from '#server/request-guards.ts';
import { threadApi } from '#server/thread-api.ts';
import { COMMENT_EVENT } from '#src/builds-path.ts';
import { LOCAL_BOARD, LOCAL_PERSON_ID } from '#src/local-board.ts';

import { openLocalDatabase } from './local-database.ts';
import { LocalThreads } from './local-threads.ts';
import { toFetchRequest, toOrigin } from './node-request.ts';
import { NodeSql } from './node-sql.ts';
import { readOutput } from './run-program.ts';

const BAD_REQUEST = 400;

export const LOCAL_BOARD_PATH = `/api/boards/${LOCAL_BOARD}/`;

// Everyone at this computer is its person, so nobody signs in.
async function readRequester(folder: string): Promise<Requester> {
  const gitName = await readOutput('git', ['config', 'user.name'], folder);
  const name = gitName === '' ? userInfo().username : gitName;

  return { kind: 'person', person: { id: LOCAL_PERSON_ID, name, photo: undefined } };
}

function sendMessage(board: ServerResponse, message: ServerMessage): void {
  board.write(`event: ${COMMENT_EVENT}\ndata: ${JSON.stringify(message)}\n\n`);
}

// The comments on the board of this computer, for its page and for a coding agent on it.
export class LocalComments {
  readonly #app: Hono<ThreadEnv>;
  readonly #boards = new Set<ServerResponse>();
  readonly #threads: LocalThreads;

  private constructor(database: DatabaseSync, identity: Requester) {
    this.#threads = new LocalThreads(new NodeSql(database), (message) => {
      for (const board of this.#boards) {
        sendMessage(board, message);
      }
    });

    this.#app = new Hono<ThreadEnv>()
      .use(refuseOtherPages, requireJson)
      .use(async (context, next) => {
        context.set('board', this.#threads);
        context.set('boardName', LOCAL_BOARD);
        context.set('identity', identity);

        return next();
      })
      .route(`${LOCAL_BOARD_PATH}threads`, threadApi);
  }

  // Takes the folder of the settings.
  public static async open(folder: string): Promise<LocalComments> {
    const [database, requester] = await Promise.all([
      openLocalDatabase(folder),
      readRequester(folder),
    ]);

    return new LocalComments(database, requester);
  }

  // Sends every thread to a new page of the board, and then each change.
  public sendChanges(board: ServerResponse): void {
    for (const message of this.#threads.listMessages()) {
      sendMessage(board, message);
    }

    this.#boards.add(board);

    board.on('close', () => {
      this.#boards.delete(board);
    });
  }

  public answer(request: IncomingMessage, response: ServerResponse): void {
    // A page that closes before its answer is no problem.
    pipeline(this.#answerThreads(request, response), response, () => undefined);
  }

  async *#answerThreads(
    request: IncomingMessage,
    response: ServerResponse,
  ): AsyncGenerator<string> {
    try {
      const env = { BOARD_ORIGIN: toOrigin(request) };
      const answer = await this.#app.fetch(toFetchRequest(request), env);
      const body = await answer.text();

      response.writeHead(answer.status, Object.fromEntries(answer.headers));

      yield body;
    } catch {
      // A request that no browser sends, such as one with the method TRACE, ends here and not the program.
      response.writeHead(BAD_REQUEST);
    }
  }
}
