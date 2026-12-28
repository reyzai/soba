import { z } from 'zod';

import type { ServerMessage } from '#server/board-messages.ts';
import type { ShareReport } from '#server/text-edit.ts';

import { GOING_AWAY, GONE, SILENCE_LIMIT_MS, UNAUTHORIZED } from '#server/room.ts';
import { SHARE_REPORT } from '#server/text-edit.ts';

// The runtime keeps the tag of a socket through the sleep of its board.
const SHARE = 'share';

const ATTACHMENT = z.object({ expiresAt: z.number(), joinedAt: z.number() });

/*
 * The commands `soba share` that run for one live board now. Each one writes the new texts of the board into the
 * files of its person. It is no participant, so the people on the board do not see it in the room.
 */
export class RunningShares {
  readonly #state: DurableObjectState;

  public constructor(state: DurableObjectState) {
    this.#state = state;
  }

  public isEmpty(): boolean {
    return this.#listSockets().length === 0;
  }

  public has(socket: WebSocket): boolean {
    return this.#state.getTags(socket).includes(SHARE);
  }

  public join(expiresAt: number): WebSocket {
    const { 0: client, 1: socket } = new WebSocketPair();

    this.#state.acceptWebSocket(socket, [SHARE]);

    socket.serializeAttachment({ expiresAt, joinedAt: Date.now() } satisfies z.infer<
      typeof ATTACHMENT
    >);

    return client;
  }

  // The runtime lists a socket until its close is complete, and its attachment says that it ended.
  public leave(socket: WebSocket): void {
    socket.serializeAttachment(null);
  }

  public announce(message: ServerMessage): void {
    for (const socket of this.#listSockets()) {
      socket.send(JSON.stringify(message));
    }
  }

  // A command can be newer than the server. It goes on, and only what the server cannot read goes.
  public readReport(frame: ArrayBuffer | string): ShareReport | undefined {
    try {
      return SHARE_REPORT.parse(JSON.parse(z.string().parse(frame)));
    } catch {
      return undefined;
    }
  }

  public close(): void {
    for (const socket of this.#listSockets()) {
      this.#disconnect(socket, GONE, 'BOARD_DELETED');
    }
  }

  // Ends the shares whose person is signed out, and those of a computer that sleeps. Answers whether one ended.
  public dropEnded(): boolean {
    const sockets = this.#listSockets();

    for (const socket of sockets) {
      const { expiresAt, joinedAt } = ATTACHMENT.parse(socket.deserializeAttachment());
      const lastPing = this.#state.getWebSocketAutoResponseTimestamp(socket)?.getTime();

      if (expiresAt <= Date.now()) {
        this.#disconnect(socket, UNAUTHORIZED, 'TOKEN_EXPIRED');
      } else if ((lastPing ?? joinedAt) < Date.now() - SILENCE_LIMIT_MS) {
        this.#disconnect(socket, GOING_AWAY, 'SILENT');
      }
    }

    return this.#listSockets().length < sockets.length;
  }

  #disconnect(socket: WebSocket, code: number, reason: string): void {
    this.leave(socket);
    socket.close(code, reason);
  }

  #listSockets(): WebSocket[] {
    return this.#state
      .getWebSockets(SHARE)
      .filter(
        (socket) => socket.readyState === WebSocket.OPEN && socket.deserializeAttachment() !== null,
      );
  }
}
