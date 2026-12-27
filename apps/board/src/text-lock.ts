import type { MessageAddress } from '@soba/bridge/message-texts';

import type { TextLock } from '#server/text-edit.ts';

import type { Participant, RoomState } from './room-state.ts';

import { isSameMessage } from './page-edits.ts';
import { room } from './room.ts';

const LONGEST_WAIT_MS = 5000;

// The server ends a lock after a minute without this.
const KEEP_EVERY_MS = 10_000;

let keptAt = 0;

function findTextLock(state: RoomState, message: MessageAddress): TextLock | undefined {
  return state.textLocks.find((lock) => isSameMessage(lock.message, message));
}

// The other participant who edits the message now.
export function findTextHolder(state: RoomState, message: MessageAddress): Participant | undefined {
  const holderId = findTextLock(state, message)?.participantId;

  return state.participants.find(({ id }) => id === holderId && id !== state.myId);
}

function hasTextLock(state: RoomState, message: MessageAddress): boolean {
  return findTextLock(state, message)?.participantId === state.myId;
}

// Runs with each change of a text. A person who thinks for a while loses the lock, and the next key takes it
// again.
export function holdText(message: MessageAddress): void {
  if (!hasTextLock(room.state, message)) {
    room.lockText(message);
  } else if (performance.now() - keptAt > KEEP_EVERY_MS) {
    keptAt = performance.now();
    room.extendTextLock();
  }
}

// Answers the ID of the lock of this person, or nothing when another person holds the message.
export async function takeTextLock(message: MessageAddress): Promise<string | null> {
  if (hasTextLock(room.state, message)) {
    return findTextLock(room.state, message)?.id ?? null;
  }

  const answer = Promise.withResolvers<string | null>();

  const stopWatch = room.subscribe(() => {
    const lock = findTextLock(room.state, message);

    if (lock !== undefined) {
      answer.resolve(lock.participantId === room.state.myId ? lock.id : null);
    }
  });

  const timer = setTimeout(() => {
    answer.resolve(null);
  }, LONGEST_WAIT_MS);

  room.lockText(message);

  const lockId = await answer.promise;

  clearTimeout(timer);
  stopWatch();

  return lockId;
}
