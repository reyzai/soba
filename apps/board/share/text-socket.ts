import ReconnectingWebSocket from 'partysocket/ws';
import { z } from 'zod';

import type { ShareReport, TextEdit } from '#server/text-edit.ts';

import { TEXT_EDIT } from '#server/text-edit.ts';
import { startHeartbeat } from '#src/heartbeat.ts';

import { openAccessSession } from './access.ts';
import { printFailure } from './run-command.ts';
import { ServerClient } from './server-client.ts';

const SERVER = z.object({ hasTextSocket: z.boolean().default(false) });
const SOCKET = z.instanceof(WebSocket);
const TEXTS_MESSAGE = z.object({ edits: z.array(TEXT_EDIT) });

// Each wait is twice as long as the one before.
const LONGEST_WAIT_MS = 300_000;
const WAIT_GROWTH = 2;

const LONGEST_CONNECT_MS = 10_000;

// The board is gone, and only a new publish makes it again.
const BOARD_DELETED = 4410;

interface TextSocketOptions {
  readonly address: string;
  // The first wait before the next try to connect.
  readonly firstRetryMs: number;
  // Gets every new text of the board, now and after each change of one.
  readonly onEdits: (edits: readonly TextEdit[]) => void;
}

/*
 * The connection to the new texts of one board. The server sends each change, so a wait takes no processor time
 * and wakes no board. It never opens a page for the sign-in, because nobody has to look at the computer then.
 */
export class TextSocket {
  readonly #options: TextSocketOptions;
  #board = '';
  #headers = new Headers();
  #lastProblem = '';
  #socket: ReconnectingWebSocket | undefined;
  #stopHeartbeat: (() => void) | undefined;

  public constructor(options: TextSocketOptions) {
    this.#options = options;
  }

  // Goes on with a connection to the same board.
  public open(board: string): void {
    if (this.#board === board && this.#isOpen()) {
      return;
    }

    this.close();
    this.#board = board;

    const readHeaders = (): Headers => this.#headers;

    // The WebSocket of Node takes headers, and that of a browser, which the types know, does not.
    function openSignedInSocket(url: string): WebSocket {
      return SOCKET.parse(Reflect.construct(WebSocket, [url, { headers: readHeaders() }]));
    }

    const socket = new ReconnectingWebSocket(async () => this.#signIn(board), null, {
      connectionTimeout: LONGEST_CONNECT_MS,
      maxReconnectionDelay: LONGEST_WAIT_MS,
      minReconnectionDelay: this.#options.firstRetryMs,
      reconnectionDelayGrowFactor: WAIT_GROWTH,
      shouldReconnectOnClose: ({ code }): boolean => code !== BOARD_DELETED,
      WebSocket: openSignedInSocket,
    });

    socket.addEventListener('message', ({ data }) => {
      this.#takeMessage(String(data));
    });

    this.#socket = socket;
    this.#stopHeartbeat = startHeartbeat(socket);
  }

  // The server sends the texts again after a lost connection, so a report that got lost comes again too.
  public report(report: ShareReport): void {
    if (this.#isOpen()) {
      this.#socket?.send(JSON.stringify(report));
    }
  }

  public close(): void {
    this.#stopHeartbeat?.();
    this.#socket?.close();
    this.#socket = undefined;
  }

  #isOpen(): boolean {
    return this.#socket?.readyState === WebSocket.OPEN;
  }

  // Node does not say why a connection did not open, so each try asks the server first.
  async #signIn(board: string): Promise<string> {
    const { address } = this.#options;

    try {
      const { headers } = await openAccessSession(address);
      const server = new ServerClient({ address, headers });
      const { hasTextSocket } = await server.readJson('/api/server', SERVER);

      if (!hasTextSocket) {
        // Another try finds the same server, until the next publish.
        this.close();

        throw new Error(`${address} runs an older Soba, which sends no new texts to your files.`);
      }

      this.#headers = headers;
    } catch (error) {
      this.#printProblem(error instanceof Error ? error : new Error(String(error)));

      throw error;
    }

    const url = new URL(`/api/boards/${encodeURIComponent(board)}/text-edits/socket`, address);

    url.protocol = url.protocol.replace('http', 'ws');

    return url.href;
  }

  // Each try can find the same problem, and the person reads it once.
  #printProblem(problem: Error): void {
    if (problem.message !== this.#lastProblem) {
      this.#lastProblem = problem.message;
      printFailure(problem);
      process.stderr.write('The new texts of the board wait until this is solved.\n');
    }
  }

  #takeMessage(data: string): void {
    if (data === 'pong') {
      return;
    }

    const { data: message } = TEXTS_MESSAGE.safeParse(JSON.parse(data));

    if (message === undefined) {
      this.#printProblem(
        new Error(`${this.#options.address} runs a newer Soba. Update the one of your project.`),
      );
    } else {
      this.#lastProblem = '';
      this.#options.onEdits(message.edits);
    }
  }
}
