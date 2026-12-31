import type { ServerMessage, ServerParticipant } from '#server/board-messages.ts';
import type { TextEdit, TextLock } from '#server/text-edit.ts';

import type { CursorPlace, ParticipantPlace } from './participant-place.ts';

import { readCursorPlace, readParticipantPlace } from './participant-place.ts';

export interface Participant extends Omit<ServerParticipant, 'place'> {
  readonly place: ParticipantPlace | null;
}

export interface LiveCursor extends CursorPlace {
  readonly x: number;
  readonly y: number;
}

// `alone` is a board with no server. It stays usable, and it shows nobody else. `outdated` is a page that
// cannot read what a newer server says.
export type Connection = 'alone' | 'deleted' | 'open' | 'outdated' | 'reconnecting' | 'signed-out';

export interface RoomState {
  readonly connection: Connection;
  readonly cursors: ReadonlyMap<string, LiveCursor>;
  // The participant whom this person picked to follow.
  readonly followedId: string | null;
  readonly followerIds: readonly string[];
  // The participant who asks the others to follow.
  readonly inviterId: string | null;
  // The person of this live board shares it now, so each saved text goes into their code.
  readonly isShareRunning: boolean;
  // The pages that the followed person did something in, by their keys.
  readonly mirroredPages: ReadonlySet<string>;
  readonly myId: string | null;
  // The participant who moved last stands last.
  readonly participants: readonly Participant[];
  // The new texts of the board: the published ones, and then those that nobody published yet.
  readonly textEdits: readonly TextEdit[];
  readonly textLocks: readonly TextLock[];
  // Grows each time that the publisher compared more pages.
  readonly changesCount: number;
  // The version of the stories that the board shows. It has none before its first publish.
  readonly version: string | null;
}

export const NOBODY = {
  cursors: new Map(),
  followedId: null,
  followerIds: [],
  inviterId: null,
  isShareRunning: false,
  mirroredPages: new Set(),
  myId: null,
  participants: [],
  textEdits: [],
  textLocks: [],
  changesCount: 0,
  version: null,
} as const satisfies Omit<RoomState, 'connection'>;

function toParticipant({ place, ...participant }: ServerParticipant): Participant {
  return { ...participant, place: readParticipantPlace(place) };
}

function removeKey<Value>(
  map: ReadonlyMap<string, Value>,
  key: string,
): ReadonlyMap<string, Value> {
  return new Map([...map].filter(([other]) => other !== key));
}

// A person can follow someone who follows a third one. All of them see the view of the last one.
function findChainEnd({ followedId, myId, participants }: RoomState): string | null {
  const places = new Map(participants.map(({ id, place }) => [id, place]));
  const passed = new Set<string>();
  let id = followedId;

  while (id !== null && id !== myId && !passed.has(id)) {
    const next = places.get(id)?.leaderId ?? null;

    if (next === null || !(places.has(next) || next === myId)) {
      return id;
    }

    passed.add(id);
    id = next;
  }

  return id;
}

// The participant whose view this board shows.
export function findLeaderId(state: RoomState): string | null {
  const end = findChainEnd(state);

  return end === state.myId ? state.followedId : end;
}

export function findMe({ myId, participants }: RoomState): Participant | undefined {
  return participants.find(({ id }) => id === myId);
}

export function findLeader(state: RoomState): Participant | undefined {
  const leaderId = findLeaderId(state);

  return state.participants.find(({ id }) => id === leaderId);
}

// The followers of this person, and the one whom this person follows.
export function listFollowPartners(state: RoomState): readonly Participant[] {
  const ids = new Set([findLeaderId(state), ...state.followerIds]);

  return state.participants.filter(({ id }) => ids.has(id));
}

// Two people cannot follow each other. The one who pressed last goes on, and the other one stops.
function stopFollowInCircle(before: RoomState, after: RoomState): RoomState {
  const isNewCircle =
    after.followedId !== null &&
    findChainEnd(before) !== before.myId &&
    findChainEnd(after) === after.myId;

  return isNewCircle ? { ...after, followedId: null } : after;
}

function movePerson(state: RoomState, id: string, place: string | null): RoomState {
  const person = state.participants.find((other) => other.id === id);

  if (person === undefined) {
    return state;
  }

  const others = state.participants.filter((other) => other !== person);
  const moved = { ...person, place: readParticipantPlace(place) };

  return stopFollowInCircle(state, { ...state, participants: [...others, moved] });
}

function moveCursor(state: RoomState, id: string, cursor: LiveCursor | null): RoomState {
  const cursors =
    cursor === null ? removeKey(state.cursors, id) : new Map(state.cursors).set(id, cursor);

  return { ...state, cursors };
}

function removePerson(state: RoomState, id: string): RoomState {
  return {
    ...state,
    cursors: removeKey(state.cursors, id),
    followedId: state.followedId === id ? null : state.followedId,
    inviterId: state.inviterId === id ? null : state.inviterId,
    participants: state.participants.filter((other) => other.id !== id),
  };
}

export function applyServerMessage(state: RoomState, message: ServerMessage): RoomState {
  switch (message.type) {
    case 'agent-runs': {
      return {
        ...state,
        participants: state.participants.map((person) =>
          person.id === message.id ? { ...person, agentRuns: message.runs } : person,
        ),
      };
    }

    case 'changes': {
      return { ...state, changesCount: state.changesCount + 1 };
    }

    case 'cursor': {
      const { cursor, id } = message;
      const place = cursor === null ? null : readCursorPlace(cursor.screen);

      return moveCursor(
        state,
        id,
        cursor === null || place === null ? null : { ...place, x: cursor.x, y: cursor.y },
      );
    }

    case 'followed': {
      return { ...state, followerIds: message.followerIds };
    }

    case 'invited': {
      return { ...state, inviterId: message.id };
    }

    case 'joined': {
      return {
        ...state,
        participants: [...state.participants, toParticipant(message.participant)],
      };
    }

    case 'left': {
      return removePerson(state, message.id);
    }

    case 'looked': {
      return movePerson(state, message.id, message.place);
    }

    case 'text-edits': {
      return { ...state, isShareRunning: message.isShareRunning, textEdits: message.edits };
    }

    case 'text-locks': {
      return { ...state, textLocks: message.locks };
    }

    case 'version': {
      return { ...state, version: message.id };
    }

    case 'welcome': {
      const { id, isShareRunning, participants, textEdits, textLocks, version } = message;

      return {
        ...NOBODY,
        connection: 'open',
        isShareRunning,
        myId: id,
        participants: participants.map((person) => toParticipant(person)),
        textEdits,
        textLocks,
        version,
      };
    }

    case 'following':
    case 'thread':
    case 'thread-deleted':

    // Falls through
    case 'threads': {
      break;
    }

    // No default
  }

  return state;
}
