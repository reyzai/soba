import type { ServerMessage } from '#server/board-messages.ts';
import type { SentPlace } from '#src/participant-place.ts';

import { BOB } from './board-server.ts';
import { SCREEN } from './render-board.tsx';

export const TEAMMATE = {
  color: 'hsl(200 70% 45%)',
  id: 'bob',
  name: BOB.name,
  personId: BOB.id,
} as const;

const PLACE: SentPlace = {
  area: { height: 100, width: 100, x: 0, y: 0 },
  flow: null,
  fullScreenCard: null,
  leaderId: null,
  middleCard: null,
  mode: 'hand',
  screen: SCREEN,
  sideBySide: null,
  state: null,
  view: { locale: 'tr', theme: 'light', viewport: 'desktop' },
};

export function toTeammatePlace(place: Partial<SentPlace>): string {
  return JSON.stringify({ ...PLACE, ...place });
}

// A page that the teammate opened before the board had flows.
export function toOlderPlace(): string {
  const { flow: _flow, ...place } = PLACE;

  return JSON.stringify(place);
}

// The teammate opens the board and looks at this place.
export function toTeammateMessage(place: Partial<SentPlace>): ServerMessage {
  return {
    participant: { ...TEAMMATE, place: toTeammatePlace(place) },
    type: 'joined',
  };
}
