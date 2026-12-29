import type { MessageAddress } from '@soba/bridge/message-texts';

import { MESSAGE_ADDRESS } from '@soba/bridge/message-texts';
import { createHash } from 'node:crypto';
import { z } from 'zod';

import type { ClientMessage, ServerMessage } from '#server/board-messages.ts';
import type { PersonIdentity } from '#server/identity.ts';
import type { TextDraft, TextEdit, TextLock } from '#server/text-edit.ts';
import type { ThreadStore } from '#server/thread-store.ts';
import type { Thread } from '#server/thread.ts';

import { CLIENT_MESSAGE, PARTICIPANT } from '#server/board-messages.ts';

export const GOING_AWAY = 1001;
const MESSAGE_TOO_BIG = 1009;

export const UNAUTHORIZED = 3000;

// The private range of close codes, after HTTP 410 Gone.
export const GONE = 4410;

// The board holds other sockets too, such as that of a running share.
const PAGE = 'page';

const HUE_COUNT = 360;

const MAX_MESSAGE_LENGTH = 8192;

// The board holds one frame of mirror events in memory while it relays it. The largest one is the
// opening snapshot of a page, of about 0.9 MB.
const MAX_MIRROR_FRAME_BYTES = 4_194_304;

// A page sends a ping every 30 seconds. A browser lets a hidden page run a timer once a minute.
export const SILENCE_LIMIT_MS = 180_000;

// One person cannot fill the screens of the others with invitations. The memory of a board holds this
// long, because the runtime lets it sleep only after 10 seconds without an event.
const INVITATION_INTERVAL_MS = 10_000;

// A person who leaves the computer blocks nobody for longer.
const TEXT_LOCK_LIFETIME_MS = 60_000;

const HELD_TEXT = z.object({ expiresAt: z.number(), id: z.string(), message: MESSAGE_ADDRESS });

// What a socket carries through the sleep of its board.
const ATTACHMENT = z.object({
  expiresAt: z.number(),
  followedId: z.string().nullable(),
  heldText: HELD_TEXT.nullable(),
  joinedAt: z.number(),
  participant: PARTICIPANT,
});

type Attachment = z.infer<typeof ATTACHMENT>;

type LockRequest = Extract<ClientMessage, { type: 'lock-text' }>;

type LockMessage =
  | Extract<ClientMessage, { type: 'keep-text-lock' }>
  | Extract<ClientMessage, { type: 'unlock-text' }>
  | LockRequest;

interface Member extends Attachment {
  readonly socket: WebSocket;
}

interface BoardState {
  readonly isShareRunning: boolean;
  readonly textEdits: TextEdit[];
  readonly version: string | null;
}

// The people on one board. What must outlast the sleep of the board sits on their sockets.
export class Room {
  readonly #state: DurableObjectState;
  readonly #threads: ThreadStore;
  readonly #invitedAt = new Map<string, number>();

  public constructor(state: DurableObjectState, threads: ThreadStore) {
    this.#state = state;
    this.#threads = threads;
    // The runtime answers a ping by itself, so a ping wakes no board.
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  public isEmpty(): boolean {
    return this.#listMembers().length === 0;
  }

  public join({ expiresAt, person }: PersonIdentity, state: BoardState): WebSocket {
    this.dropExpiredMembers();

    const { 0: client, 1: socket } = new WebSocketPair();
    const { email, id: personId, name, photo } = person;
    const id = crypto.randomUUID();

    const participant = {
      color: this.#toColor(email),
      id,
      name,
      personId,
      photo,
      place: null,
    };

    this.#state.acceptWebSocket(socket, [PAGE]);

    this.#saveMember({
      expiresAt,
      followedId: null,
      heldText: null,
      joinedAt: Date.now(),
      participant,
      socket,
    });

    const participants = this.#listMembers().map((member) => member.participant);

    this.#sendMessage(socket, {
      ...state,
      id,
      participants,
      textLocks: this.#listTextLocks(),
      type: 'welcome',
    });

    this.#notifyOthers(id, { participant, type: 'joined' });

    return client;
  }

  public receive(socket: WebSocket, frame: ArrayBuffer | string): void {
    this.dropExpiredMembers();

    const sender = this.#readMember(socket);

    if (sender === undefined) {
      return;
    }

    if (frame instanceof ArrayBuffer) {
      this.#relayMirrorFrame(sender, frame);
    } else {
      this.#receiveMessage(sender, frame);
    }
  }

  public leave(socket: WebSocket): void {
    this.dropExpiredMembers();

    const leaver = this.#readMember(socket);

    if (leaver !== undefined) {
      this.#remove(leaver);
    }
  }

  public announce(message: ServerMessage): void {
    this.dropExpiredMembers();

    for (const { socket } of this.#listMembers()) {
      this.#sendMessage(socket, message);
    }
  }

  // Each person learns by it whether the thread waits for them.
  public announceThread(thread: Thread): void {
    this.dropExpiredMembers();
    this.#sendThread(thread, this.#listMembers());
  }

  // To every page of the person.
  public sendThread(thread: Thread, personId: string): void {
    this.dropExpiredMembers();

    const pages = this.#listMembers().filter(
      ({ participant }) => participant.personId === personId,
    );

    this.#sendThread(thread, pages);
  }

  public close(): void {
    for (const member of this.#listMembers()) {
      this.#disconnect(member, GONE, 'BOARD_DELETED');
    }
  }

  // A page whose computer sleeps or whose network breaks closes no socket.
  public dropSilentMembers(): void {
    const oldestSign = Date.now() - SILENCE_LIMIT_MS;

    for (const member of this.#listMembers()) {
      const lastPing = this.#state.getWebSocketAutoResponseTimestamp(member.socket)?.getTime();

      if ((lastPing ?? member.joinedAt) < oldestSign) {
        this.#disconnect(member, GOING_AWAY, 'SILENT');
      }
    }
  }

  // Runs before each frame too, so no frame goes to or from a person whose token expired.
  public dropExpiredMembers(): void {
    for (const member of this.#listMembers()) {
      if (member.expiresAt <= Date.now()) {
        this.#disconnect(member, UNAUTHORIZED, 'TOKEN_EXPIRED');
      }
    }
  }

  // Whether the person still holds this lock of the message. An expired one counts until somebody else asks
  // for the message.
  public hasTextLock({ catalog, key, lockId }: TextDraft, personId: string): boolean {
    const holder = this.#findHolder({ catalog, key });

    return holder?.heldText?.id === lockId && holder.participant.personId === personId;
  }

  public endTextLock(lockId: string): void {
    const holder = this.#listMembers().find(({ heldText }) => heldText?.id === lockId);

    if (holder !== undefined) {
      this.#saveMember({ ...holder, heldText: null });
      this.#announceTextLocks();
    }
  }

  // Runs before a person takes a message too, so nobody waits for an expired lock.
  public dropExpiredTextLocks(): void {
    for (const { heldText } of this.#listMembers()) {
      if (heldText !== null && heldText.expiresAt <= Date.now()) {
        this.endTextLock(heldText.id);
      }
    }
  }

  #isLockMessage(message: ClientMessage): message is LockMessage {
    return ['keep-text-lock', 'lock-text', 'unlock-text'].includes(message.type);
  }

  #runLockMessage(sender: Member, message: LockMessage): void {
    if (message.type === 'lock-text') {
      this.#lockText(sender, message);
    } else if (message.type === 'keep-text-lock') {
      this.#extendTextLock(sender);
    } else if (sender.heldText !== null) {
      this.endTextLock(sender.heldText.id);
    }
  }

  #receiveMessage(sender: Member, text: string): void {
    if (text.length > MAX_MESSAGE_LENGTH) {
      this.#disconnect(sender, MESSAGE_TOO_BIG, 'MESSAGE_TOO_BIG');

      return;
    }

    const message = this.#parseMessage(text);

    // A page can be newer than the server. It stays, and only its unknown message goes.
    if (message === undefined) {
      return;
    }

    if (this.#isLockMessage(message)) {
      this.#runLockMessage(sender, message);
    } else {
      this.#runMessage(sender, message);
    }
  }

  #runMessage(sender: Member, message: Exclude<ClientMessage, LockMessage>): void {
    const { id } = sender.participant;

    switch (message.type) {
      case 'agent-runs': {
        this.#saveMember({
          ...sender,
          participant: { ...sender.participant, agentRuns: message.runs },
        });

        this.#notifyOthers(id, { id, runs: message.runs, type: 'agent-runs' });

        break;
      }

      case 'cursor': {
        this.#notifyOthers(id, { cursor: message.cursor, id, type: 'cursor' });

        break;
      }

      case 'follow': {
        this.#follow(sender, message.id);

        break;
      }

      case 'invite': {
        this.#invite(sender.participant);

        break;
      }

      case 'look': {
        this.#saveMember({
          ...sender,
          participant: { ...sender.participant, place: message.place },
        });

        this.#notifyOthers(id, { id, place: message.place, type: 'looked' });

        break;
      }

      case 'read-threads': {
        this.#sendThreads(sender, message.after ?? 0);

        break;
      }

      // No default
    }
  }

  #sendThreads({ participant, socket }: Member, after: number): void {
    const page = this.#threads.listThreads({ after });
    const unreadIds = new Set(this.#threads.listUnreadThreadIds(participant.personId));
    const unreadThreadIds = page.threads.flatMap(({ id }) => (unreadIds.has(id) ? [id] : []));

    this.#sendMessage(socket, {
      ...page,
      type: 'threads',
      ...(unreadThreadIds.length > 0 && { unreadThreadIds }),
    });
  }

  #sendThread(thread: Thread, members: readonly Member[]): void {
    for (const { participant, socket } of members) {
      const isUnread = this.#threads.isUnread(thread.id, participant.personId);

      this.#sendMessage(socket, { ...(isUnread && { isUnread }), thread, type: 'thread' });
    }
  }

  #lockText(sender: Member, { isTakeover, message }: LockRequest): void {
    this.dropExpiredTextLocks();

    const { id, personId } = sender.participant;
    const holder = this.#findHolder(message);

    // After a short loss of the connection, the lock is still on the earlier socket of the same person.
    const isHeldByOther = holder !== undefined && holder.participant.personId !== personId;

    if (isHeldByOther && !isTakeover) {
      // Tells the page why it does not get the message.
      this.#sendMessage(sender.socket, { locks: this.#listTextLocks(), type: 'text-locks' });

      return;
    }

    if (holder !== undefined && holder.participant.id !== id) {
      this.#saveMember({ ...holder, heldText: null });
    }

    this.#saveMember({
      ...sender,
      heldText: {
        expiresAt: Date.now() + TEXT_LOCK_LIFETIME_MS,
        id: crypto.randomUUID(),
        message,
      },
    });

    this.#announceTextLocks();
  }

  // Also after its time, because nobody took the message while the lock is still on the socket.
  #extendTextLock(sender: Member): void {
    if (sender.heldText !== null) {
      this.#saveMember({
        ...sender,
        heldText: { ...sender.heldText, expiresAt: Date.now() + TEXT_LOCK_LIFETIME_MS },
      });
    }
  }

  #announceTextLocks(): void {
    this.announce({ locks: this.#listTextLocks(), type: 'text-locks' });
  }

  #findHolder({ catalog, key }: MessageAddress): Member | undefined {
    return this.#listMembers().find(
      ({ heldText }) => heldText?.message.catalog === catalog && heldText.message.key === key,
    );
  }

  #listTextLocks(): TextLock[] {
    return this.#listMembers().flatMap(({ heldText, participant }) =>
      heldText === null
        ? []
        : [{ id: heldText.id, message: heldText.message, participantId: participant.id }],
    );
  }

  #relayMirrorFrame(sender: Member, frame: ArrayBuffer): void {
    if (frame.byteLength > MAX_MIRROR_FRAME_BYTES) {
      this.#disconnect(sender, MESSAGE_TOO_BIG, 'MIRROR_FRAME_TOO_BIG');

      return;
    }

    for (const { socket } of this.#listFollowers(sender.participant.id)) {
      socket.send(frame);
    }
  }

  #follow(follower: Member, id: string | null): void {
    const followed = this.#listMembers().find(
      ({ participant }) => participant.id === id && id !== follower.participant.id,
    );

    const followedId = followed?.participant.id ?? null;

    this.#saveMember({ ...follower, followedId });
    this.#sendMessage(follower.socket, { id: followedId, type: 'following' });

    if (follower.followedId !== followedId) {
      this.#notifyFollowed(follower.followedId);
    }

    this.#notifyFollowed(followedId);
  }

  // Passes over an invitation that comes too soon after the last one of the same person.
  #invite({ id, personId }: Member['participant']): void {
    const now = Date.now();

    if (now - (this.#invitedAt.get(personId) ?? 0) >= INVITATION_INTERVAL_MS) {
      this.#invitedAt.set(personId, now);
      this.#notifyOthers(id, { id, type: 'invited' });
    }
  }

  #notifyFollowed(id: string | null): void {
    const followed = this.#listMembers().find(({ participant }) => participant.id === id);

    if (followed !== undefined) {
      const followers = this.#listFollowers(followed.participant.id);

      this.#sendMessage(followed.socket, {
        followerIds: followers.map(({ participant }) => participant.id),
        type: 'followed',
      });
    }
  }

  #disconnect(member: Member, code: number, reason: string): void {
    this.#remove(member);
    member.socket.close(code, reason);
  }

  #remove({ followedId, heldText, participant, socket }: Member): void {
    socket.serializeAttachment(null);
    this.#notifyOthers(participant.id, { id: participant.id, type: 'left' });
    this.#notifyFollowed(followedId);

    if (heldText !== null) {
      this.#announceTextLocks();
    }
  }

  #notifyOthers(id: string, message: ServerMessage): void {
    for (const { participant, socket } of this.#listMembers()) {
      if (participant.id !== id) {
        this.#sendMessage(socket, message);
      }
    }
  }

  #listFollowers(id: string): Member[] {
    return this.#listMembers().filter(({ followedId }) => followedId === id);
  }

  #listMembers(): Member[] {
    return this.#state.getWebSockets(PAGE).flatMap((socket) => {
      const member = socket.readyState === WebSocket.OPEN ? this.#readMember(socket) : undefined;

      return member === undefined ? [] : [member];
    });
  }

  // Answers nothing for a socket whose member left. The runtime lists it until its close is complete.
  #readMember(socket: WebSocket): Member | undefined {
    const attachment = ATTACHMENT.nullable().parse(socket.deserializeAttachment());

    return attachment === null ? undefined : { ...attachment, socket };
  }

  #saveMember({ socket, ...attachment }: Member): void {
    socket.serializeAttachment(attachment satisfies Attachment);
  }

  // One person has the same colour on every board. The hash spreads similar emails over the hues.
  #toColor(email: string): string {
    const hue = createHash('sha256').update(email).digest().readUInt32BE() % HUE_COUNT;

    return `hsl(${String(hue)} 70% 45%)`;
  }

  #parseMessage(text: string): ClientMessage | undefined {
    try {
      return CLIENT_MESSAGE.parse(JSON.parse(text));
    } catch {
      return undefined;
    }
  }

  #sendMessage(socket: WebSocket, message: ServerMessage): void {
    socket.send(JSON.stringify(message));
  }
}
