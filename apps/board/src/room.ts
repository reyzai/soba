import type { MessageAddress } from '@soba/bridge/message-texts';

import ReconnectingWebSocket from 'partysocket/ws';
import { z } from 'zod';

import type { SharedAgentRun } from '#server/agent-run.ts';
import type { ClientMessage } from '#server/board-messages.ts';

import { SERVER_MESSAGE } from '#server/board-messages.ts';

import type { MirrorFrame } from './mirror-frame.ts';
import type { SentPlace } from './participant-place.ts';
import type { Connection, LiveCursor, RoomState } from './room-state.ts';

import { ExternalStore, useExternalStore } from './external-store.ts';
import { startHeartbeat } from './heartbeat.ts';
import { MirrorEvents } from './mirror-events.ts';
import { readMirrorFrame, toMirrorKey, writeMirrorFrame } from './mirror-frame.ts';
import { needsSignIn } from './needs-sign-in.ts';
import { applyServerMessage, findLeaderId, NOBODY } from './room-state.ts';
import { takeThreadMessage } from './threads.ts';

// Each wait is longer than the one before. The random part keeps the boards from coming back at once.
const FIRST_WAIT_MS = 1000;
const LONGEST_WAIT_MS = 30_000;
const WAIT_GROWTH = 1.7;

// A server that does not answer must not hold the next try.
const LONGEST_CHECK_MS = 5000;

// The close codes after which a new connection cannot help.
const BOARD_DELETED = 4410;
const TOKEN_EXPIRED = 3000;

const SOCKET_DATA = z.union([z.instanceof(ArrayBuffer), z.string()]);

function toConnection(closeCode: number): Connection {
  if (closeCode === TOKEN_EXPIRED) {
    return 'signed-out';
  }

  return closeCode === BOARD_DELETED ? 'deleted' : 'reconnecting';
}

// The people on this board, as the server tells them. With no server it stays empty.
class Room {
  readonly #mirror = new MirrorEvents();
  #agentRuns: readonly SharedAgentRun[] = [];
  #board: string | undefined;
  #place = '';
  #socket: ReconnectingWebSocket | undefined;
  #stopHeartbeat: (() => void) | undefined;
  readonly #store = new ExternalStore<RoomState>({ ...NOBODY, connection: 'alone' });

  public readonly subscribe = this.#store.subscribe;
  public readonly watchMirror = this.#mirror.watch.bind(this.#mirror);

  public get state(): RoomState {
    return this.#store.state;
  }

  // The board of the server that this person is on.
  public get board(): string | undefined {
    return this.#board;
  }

  // Leaves the board before, if there is one.
  public join(board: string): void {
    this.#leaveBoard();
    this.#board = board;

    const address = new URL(`/api/boards/${encodeURIComponent(board)}/socket`, location.href);

    address.protocol = address.protocol.replace('http', 'ws');

    const readAddress = async (): Promise<string> => {
      if (this.state.connection === 'reconnecting') {
        await this.#endSessionIfSignedOut();
      }

      return address.href;
    };

    const socket = new ReconnectingWebSocket(readAddress, null, {
      maxReconnectionDelay: LONGEST_WAIT_MS,
      minReconnectionDelay: FIRST_WAIT_MS * (1 + Math.random()),
      reconnectionDelayGrowFactor: WAIT_GROWTH,
      shouldReconnectOnClose: ({ code }): boolean => toConnection(code) === 'reconnecting',
    });

    socket.binaryType = 'arraybuffer';

    socket.addEventListener('message', ({ data }) => {
      // A socket that this person left can still have a message on its way.
      if (socket === this.#socket) {
        this.#takeMessage(SOCKET_DATA.parse(data));
      }
    });

    socket.addEventListener('close', ({ code }) => {
      if (socket !== this.#socket) {
        return;
      }

      const { connection: before } = this.state;
      const connection = toConnection(code);

      // A new connection of an outdated page reads no more than this one. The socket sends the event for the
      // end of the session too.
      if (before !== 'signed-out') {
        this.#leave(before === 'outdated' && connection === 'reconnecting' ? before : connection);
      }
    });

    this.#stopHeartbeat = startHeartbeat(socket);
    this.#socket = socket;
  }

  // Stops the tries of a board whose person is signed out.
  public endSession(): void {
    this.#leave('signed-out');
    this.#socket?.close();
  }

  public connectAgain(): void {
    this.#leave('reconnecting');
    this.#socket?.reconnect();
  }

  public sendCursor(cursor: LiveCursor | null): void {
    if (cursor === null) {
      this.#send({ cursor, type: 'cursor' });

      return;
    }

    const { x, y, ...place } = cursor;

    this.#send({ cursor: { screen: JSON.stringify(place), x, y }, type: 'cursor' });
  }

  public sendPlace(place: SentPlace): void {
    const text = JSON.stringify(place);

    if (text !== this.#place) {
      this.#place = text;
      this.#sendLastPlace();
    }
  }

  // Tells the others which agents of this person work here.
  public sendAgentRuns(runs: readonly SharedAgentRun[]): void {
    if (JSON.stringify(runs) !== JSON.stringify(this.#agentRuns)) {
      this.#agentRuns = runs;
      this.#sendLastAgentRuns();
    }
  }

  public follow(id: string): void {
    this.#update({ ...this.state, followedId: id, inviterId: null });
  }

  public stopFollow(): void {
    if (this.state.followedId !== null) {
      this.#update({ ...this.state, followedId: null });
    }
  }

  // Asks the others to follow this person.
  public sendInvitation(): void {
    this.#send({ type: 'invite' });
  }

  public refuseInvitation(): void {
    this.#update({ ...this.state, inviterId: null });
  }

  // One person at a time edits a message.
  public lockText({ catalog, key }: MessageAddress): void {
    this.#send({ isTakeover: false, message: { catalog, key }, type: 'lock-text' });
  }

  // Ends the lock of the person who edits the message now.
  public takeOverText({ catalog, key }: MessageAddress): void {
    this.#send({ isTakeover: true, message: { catalog, key }, type: 'lock-text' });
  }

  public extendTextLock(): void {
    this.#send({ type: 'keep-text-lock' });
  }

  public unlockText(): void {
    this.#send({ type: 'unlock-text' });
  }

  public sendMirrorFrame(frame: MirrorFrame): void {
    const bytes = writeMirrorFrame(frame);

    if (bytes !== undefined && this.#isOpen()) {
      this.#socket?.send(bytes);
    }
  }

  // A browser does not say why a connection did not open, so each new try asks the server first. A
  // computer that slept past the end of the session gets no close code.
  async #endSessionIfSignedOut(): Promise<void> {
    try {
      const answer = await fetch('/api/boards', {
        redirect: 'manual',
        signal: AbortSignal.timeout(LONGEST_CHECK_MS),
      });

      if (needsSignIn(answer)) {
        this.endSession();
      }
    } catch {
      // The connection finds the same problem, and tries again.
    }
  }

  // This person stays, so their own face does not go away until the next board welcomes them.
  #leaveBoard(): void {
    const { connection, myId, participants } = this.state;
    const socket = this.#socket;

    this.#stopHeartbeat?.();
    this.#socket = undefined;
    socket?.close();
    this.#agentRuns = [];

    this.#update({
      ...NOBODY,
      connection,
      myId,
      participants: participants.filter(({ id }) => id === myId),
    });
  }

  // Forgets the people. The pages keep the new texts until the server tells them again.
  #leave(connection: Connection): void {
    const { isShareRunning, textEdits } = this.state;

    this.#update({ ...NOBODY, connection, isShareRunning, textEdits });
  }

  #isOpen(): boolean {
    return this.#socket?.readyState === WebSocket.OPEN;
  }

  // A message that waits for a connection is old when it arrives, so each one goes now or never.
  #send(message: ClientMessage): void {
    if (this.#isOpen()) {
      this.#socket?.send(JSON.stringify(message));
    }
  }

  #sendLastAgentRuns(): void {
    this.#send({ runs: [...this.#agentRuns], type: 'agent-runs' });
  }

  #sendLastPlace(): void {
    if (this.#place !== '') {
      this.#send({ place: this.#place, type: 'look' });
    }
  }

  #takeMessage(data: ArrayBuffer | string): void {
    if (data instanceof ArrayBuffer) {
      const frame = readMirrorFrame(data);

      if (frame !== undefined && this.state.followedId !== null) {
        const key = toMirrorKey(frame);

        this.#mirror.add(frame);

        if (!this.state.mirroredPages.has(key)) {
          const mirroredPages = new Set([...this.state.mirroredPages, key]);

          this.#update({ ...this.state, mirroredPages });
        }
      }
    } else if (data !== 'pong') {
      const { data: message } = SERVER_MESSAGE.safeParse(JSON.parse(data));

      if (message === undefined) {
        this.#update({ ...this.state, connection: 'outdated' });
      } else {
        this.#update(applyServerMessage(this.state, message));

        if (message.type === 'welcome') {
          this.#sendLastPlace();

          if (this.#agentRuns.length > 0) {
            this.#sendLastAgentRuns();
          }
        }

        const request = takeThreadMessage(message);

        if (request !== undefined) {
          this.#send(request);
        }
      }
    }
  }

  #update(state: RoomState): void {
    const before = findLeaderId(this.state);
    const leaderId = findLeaderId(state);

    if (leaderId !== before) {
      this.#mirror.clear();
      this.#send({ id: leaderId, type: 'follow' });
    }

    this.#store.update(
      leaderId === before ? state : { ...state, mirroredPages: NOBODY.mirroredPages },
    );
  }
}

export const room = new Room();

export function useRoom<Value>(select: (state: RoomState) => Value): Value {
  return useExternalStore(room, select);
}
