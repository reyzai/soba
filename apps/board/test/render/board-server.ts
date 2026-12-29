import type { MessageAddress } from '@soba/bridge/message-texts';

import { act, waitFor } from '@testing-library/react';
import { HttpResponse, ws } from 'msw';
import { http } from 'msw/http';
import { setupServer } from 'msw/node';
import { expect, onTestFinished } from 'vitest';
import { z } from 'zod';

import type { Account } from '#server/account.ts';
import type { SharedAgentRun } from '#server/agent-run.ts';
import type { ClientMessage, ServerMessage } from '#server/board-messages.ts';
import type { ProjectPerson } from '#server/people-list.ts';
import type { TextLock } from '#server/text-edit.ts';
import type { Author, Thread } from '#server/thread.ts';
import type { MirrorFrame } from '#src/mirror-frame.ts';

import { CLIENT_MESSAGE } from '#server/board-messages.ts';
import { dropDraft, toEditDraftName, toReplyDraftName } from '#src/drafts.ts';
import { writeMirrorFrame } from '#src/mirror-frame.ts';
import { room } from '#src/room.ts';

import { waitForNextTask } from './next-task.ts';

export const BOARD = 'branch:main';
export const THREADS_PATH = `/api/boards/${encodeURIComponent(BOARD)}/threads`;

// The page of each story. It is blank, and the test runs the page itself.
export const STORY_URL = `${location.origin}/web/iframe.html`;

export const ALICE = {
  id: 'person-alice',
  isAgent: false,
  kind: 'person',
  name: 'Alice Adams',
} as const satisfies Author;

export const BOB = {
  id: 'person-bob',
  isAgent: false,
  kind: 'person',
  name: 'Bob Brown',
} as const satisfies Author;

// The account of the person at the board.
export const ACCOUNT: Account = {
  email: 'alice@example.com',
  expiresAt: '2026-12-28T10:05:00.000Z',
  name: ALICE.name,
};

const WELCOME = {
  id: 'alice',
  isShareRunning: false,
  participants: [
    {
      color: 'hsl(20 70% 45%)',
      id: 'alice',
      name: ALICE.name,
      personId: ALICE.id,
      place: null,
    },
  ],
  textEdits: [],
  textLocks: [],
  type: 'welcome',
  version: null,
} as const satisfies ServerMessage;

const boardSocket = ws.link('ws://*/api/boards/:board/socket');

// A server of a newer version has messages that this board does not know.
interface UnknownMessage {
  readonly type: 'from-a-newer-server';
}

type SentCursor = Extract<ClientMessage, { type: 'cursor' }>['cursor'];

let sendBytes: ((bytes: Uint8Array<ArrayBuffer>) => void) | null = null;
let send: ((message: ServerMessage | UnknownMessage) => void) | null = null;
let close: ((code?: number) => void) | null = null;
let serverThreads: readonly Thread[] = [];
let sentPlace: string | null = null;
let sentCursors: readonly SentCursor[] = [];
let sentRuns: readonly SharedAgentRun[] = [];
let people: readonly ProjectPerson[] = [];
let textLock: TextLock | null = null;
let lockCount = 0;

function sendTextLock(): void {
  send?.({ locks: textLock === null ? [] : [textLock], type: 'text-locks' });
}

function lockText(message: MessageAddress, participantId: string): void {
  lockCount += 1;
  textLock = { id: `lock-${lockCount}`, message, participantId };
}

// A test adds the answers of the other REST routes with `server.use`.
export const server = setupServer(
  boardSocket.addEventListener('connection', ({ client }) => {
    send = (message): void => {
      client.send(JSON.stringify(message));
    };

    sendBytes = (bytes): void => {
      client.send(bytes.buffer);
    };

    close = (code): void => {
      client.close(code);
    };

    client.addEventListener('message', ({ data }) => {
      if (data === 'ping') {
        client.send('pong');

        return;
      }

      const { data: message } = CLIENT_MESSAGE.safeParse(JSON.parse(z.string().parse(data)));

      if (message?.type === 'read-threads') {
        send?.({ next: null, threads: [...serverThreads], type: 'threads' });
      }

      if (message?.type === 'agent-runs') {
        sentRuns = message.runs;
      }

      if (message?.type === 'cursor') {
        sentCursors = [...sentCursors, message.cursor];
      }

      if (message?.type === 'look') {
        sentPlace = message.place;
      }

      // One person at a time holds a message, and only a take-over ends the lock of the other.
      if (message?.type === 'lock-text') {
        if (message.isTakeover || textLock === null || textLock.participantId === WELCOME.id) {
          lockText(message.message, WELCOME.id);
        }

        sendTextLock();
      }

      if (message?.type === 'unlock-text' && textLock?.participantId === WELCOME.id) {
        textLock = null;
        sendTextLock();
      }
    });

    send(WELCOME);
  }),
  http.get(STORY_URL, () => HttpResponse.html('')),
  http.get('/api/boards/:board/people', () => HttpResponse.json({ people })),
  http.post(
    '/api/boards/:board/threads/:thread/read',
    () => new HttpResponse(null, { status: 204 }),
  ),
  http.get('/api/inbox', () => HttpResponse.json({ items: [] })),
  http.get('/api/account', () => HttpResponse.json(ACCOUNT)),
  // The room asks before each new try whether the session goes on.
  http.get('/api/boards', () => HttpResponse.json({ boards: [] })),
);

server.listen({ onUnhandledFrame: 'error' });

// What the others hear about the place of this person.
export function readSentPlace(): string | null {
  return sentPlace;
}

// The cursors of this person that the others heard since the room opened.
export function listSentCursors(): readonly SentCursor[] {
  return sentCursors;
}

// The runs that the others see at the place of this person.
export function listSentRuns(): readonly SharedAgentRun[] {
  return sentRuns;
}

// The people of the project, until the end of the test.
export function setPeople(newPeople: readonly ProjectPerson[]): void {
  people = newPeople;

  onTestFinished(() => {
    people = [];
  });
}

// The board hears the message within the act.
export async function sendToBoard(message: ServerMessage): Promise<void> {
  await act(async () => {
    send?.(message);
    await waitForNextTask();
  });
}

// What the person whom this board follows did in a page.
export async function sendMirrorFrame(frame: MirrorFrame): Promise<void> {
  const bytes = writeMirrorFrame(frame);

  await act(async () => {
    if (bytes !== undefined) {
      sendBytes?.(bytes);
    }

    await waitForNextTask();
  });
}

export async function sendUnknownMessage(): Promise<void> {
  await act(async () => {
    send?.({ type: 'from-a-newer-server' });
    await waitForNextTask();
  });
}

// Another participant opens the message, or takes it from this person.
export async function grantTextLock(participantId: string, message: MessageAddress): Promise<void> {
  lockText(message, participantId);

  await act(async () => {
    sendTextLock();
    await waitForNextTask();
  });
}

// The lock that the server has now.
export function readTextLock(): TextLock | null {
  return textLock;
}

// The room joins once in each file. A second welcome starts it again, as after a lost connection. A room
// that ended its own session has no connection, so it connects again.
export async function openRoom(threads: readonly Thread[] = []): Promise<void> {
  serverThreads = threads;
  sentCursors = [];
  textLock = null;

  // A test before can leave the room on another board.
  if (send === null || room.board !== BOARD) {
    room.join(BOARD);
  } else if (room.state.connection === 'signed-out') {
    room.connectAgain();
  } else {
    await sendToBoard(WELCOME);
  }

  await waitFor(() => {
    expect(room.state.connection).toBe('open');
  });
}

// Ends the connection, and refuses each new one until the end of the test. The next room joins again.
export async function closeRoom(code?: number): Promise<void> {
  server.use(
    boardSocket.addEventListener('connection', ({ client }) => {
      client.close();
    }),
  );

  await act(async () => {
    close?.(code);
    await waitForNextTask();
  });

  send = null;
}

// The texts of a test outlive its board. The next room has other threads, so the board would give them
// back there.
export function dropThreadDrafts(): void {
  for (const { comments, id } of serverThreads) {
    dropDraft(toReplyDraftName(id));

    for (const comment of comments) {
      dropDraft(toEditDraftName(comment.id));
    }
  }
}
