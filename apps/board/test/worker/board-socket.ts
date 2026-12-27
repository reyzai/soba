import type { JWTPayload } from 'jose';

import { z } from 'zod';

import type { ClientMessage, ServerMessage } from '#server/board-messages.ts';

import { SERVER_MESSAGE } from '#server/board-messages.ts';

import { toBoardPath } from './upload.ts';
import { BOARD_ORIGIN, send } from './worker-request.ts';

const NORMAL_CLOSURE = 1000;

const OPEN_HEADERS = { origin: BOARD_ORIGIN, upgrade: 'websocket' };

const DATA = z.union([z.instanceof(ArrayBuffer), z.string()]);

// Mirror events, a message, or the answer to a ping.
export type Frame = ArrayBuffer | ServerMessage | 'pong';

// The frames that one page of the board gets, in their order.
class BoardSocket {
  readonly #closed = Promise.withResolvers<number>();
  readonly #frames: Frame[] = [];
  readonly #readers: ((frame: Frame) => void)[] = [];
  readonly #socket: WebSocket;

  public constructor(socket: WebSocket) {
    this.#socket = socket;
    socket.binaryType = 'arraybuffer';

    socket.addEventListener('message', (event) => {
      this.#receive(this.#parseFrame(event));
    });

    socket.addEventListener('close', ({ code }) => {
      this.#closed.resolve(code);
    });

    socket.accept();
  }

  public async read(): Promise<Frame> {
    const frame = this.#frames.shift();

    if (frame !== undefined) {
      return frame;
    }

    const { promise, resolve } = Promise.withResolvers<Frame>();

    this.#readers.push(resolve);

    return promise;
  }

  public async waitForClose(): Promise<number> {
    return this.#closed.promise;
  }

  public send(message: ClientMessage): void {
    this.sendFrame(JSON.stringify(message));
  }

  public sendFrame(frame: ArrayBuffer | string): void {
    this.#socket.send(frame);
  }

  public close(): void {
    this.#socket.close(NORMAL_CLOSURE);
  }

  #receive(frame: Frame): void {
    const resolve = this.#readers.shift();

    if (resolve === undefined) {
      this.#frames.push(frame);
    } else {
      resolve(frame);
    }
  }

  #parseFrame(event: MessageEvent): Frame {
    const data = DATA.parse(event.data);

    if (data instanceof ArrayBuffer) {
      return data;
    }

    return data === 'pong' ? data : SERVER_MESSAGE.parse(JSON.parse(data));
  }
}

export async function requestSocket(
  claims: JWTPayload,
  board: string,
  headers: Readonly<Record<string, string>> = OPEN_HEADERS,
): Promise<Response> {
  return send(claims, `${toBoardPath(board)}/socket`, { headers });
}

type Welcome = Extract<ServerMessage, { type: 'welcome' }>;

export interface Visit extends Omit<Welcome, 'type'> {
  readonly socket: BoardSocket;
}

export async function openBoard(claims: JWTPayload, board: string): Promise<Visit> {
  const { status, webSocket } = await requestSocket(claims, board);

  if (webSocket === null) {
    throw new Error(`The board opened no socket: ${String(status)}`);
  }

  const socket = new BoardSocket(webSocket);
  const welcome = await socket.read();

  if (welcome instanceof ArrayBuffer || welcome === 'pong' || welcome.type !== 'welcome') {
    throw new Error('The first frame is no welcome.');
  }

  const { id, participants, textEdits, textLocks, version } = welcome;

  return { id, participants, socket, textEdits, textLocks, version };
}
