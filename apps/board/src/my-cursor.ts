import { POINTER_INTERVAL_MS, Throttle } from '@soba/bridge';

import type { LiveCursor } from './room-state.ts';

import { room } from './room.ts';
import { settings } from './settings.ts';

function sendCursor(cursor: LiveCursor): void {
  room.sendCursor(settings.state.isMyCursorShown ? cursor : null);
}

// The cursor of this person, as the others see it. It stays at its last point while the pointer rests.
class MyCursor {
  #last: LiveCursor | null = null;

  readonly #cursors = new Throttle(POINTER_INTERVAL_MS, (cursor: LiveCursor) => {
    this.#last = cursor;
    sendCursor(cursor);
  });

  public move(cursor: LiveCursor | null): void {
    if (cursor !== null) {
      this.#cursors.send(cursor);
    }
  }

  // The canvas of the cursor goes away.
  public hide(): void {
    this.#cursors.cancel();
    this.#last = null;
    room.sendCursor(null);
  }

  // A person who joins knows no cursor, and neither does a server that this board connects to again.
  public watchNewPeople(): () => void {
    let known = room.state.participants;

    return room.subscribe(() => {
      const { participants } = room.state;

      if (participants === known) {
        return;
      }

      const ids = new Set(known.map(({ id }) => id));
      const hasNewPerson = participants.some(({ id }) => !ids.has(id));

      known = participants;

      if (hasNewPerson && this.#last !== null) {
        sendCursor(this.#last);
      }
    });
  }
}

export const myCursor = new MyCursor();
