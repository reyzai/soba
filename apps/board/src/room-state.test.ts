import { expect, it } from 'vitest';

import type { ServerMessage, ServerParticipant } from '#server/board-messages.ts';

import type { RoomState } from './room-state.ts';

import { applyServerMessage, findLeaderId, NOBODY } from './room-state.ts';

const PLACE = {
  area: { height: 900, width: 1300, x: 0, y: 0 },
  fullScreenCard: null,
  leaderId: null,
  mode: 'hand',
  screen: 'Settings / Members',
  sideBySide: null,
  state: null,
  view: { locale: 'tr', theme: 'light', viewport: 'desktop' },
};

function toPerson(id: string): ServerParticipant {
  return {
    color: 'hsl(20 70% 45%)',
    id,
    name: id,
    personId: `person-${id}`,
    place: JSON.stringify(PLACE),
  };
}

function toLook(id: string, leaderId: string | null): ServerMessage {
  return { id, place: JSON.stringify({ ...PLACE, leaderId }), type: 'looked' };
}

function toRoom(...messages: readonly ServerMessage[]): RoomState {
  const welcome: ServerMessage = {
    id: 'me',
    isShareRunning: false,
    participants: [toPerson('me'), toPerson('bob'), toPerson('carol')],
    textEdits: [],
    textLocks: [],
    type: 'welcome',
    version: 'one',
  };

  let state: RoomState = { ...NOBODY, connection: 'open' };

  for (const message of [welcome, ...messages]) {
    state = applyServerMessage(state, message);
  }

  return state;
}

it('shows the view of the last person in a chain of followers', () => {
  const room = toRoom(toLook('bob', 'carol'));

  expect(findLeaderId({ ...room, followedId: 'bob' })).toBe('carol');
});

it('goes on with the follow that came last when two people follow each other', () => {
  const following = { ...toRoom(), followedId: 'bob' };
  const followedBack = applyServerMessage(following, toLook('bob', 'me'));

  expect(followedBack.followedId).toBeNull();

  const followingBack = { ...toRoom(toLook('bob', 'me')), followedId: 'bob' };

  expect(findLeaderId(followingBack)).toBe('bob');
});

it('ends the follow and removes the cursor of a person who left', () => {
  const room = {
    ...toRoom({
      cursor: {
        screen: JSON.stringify({ canvas: PLACE.screen, page: null, viewport: 'desktop' }),
        x: 10,
        y: 20,
      },
      id: 'bob',
      type: 'cursor',
    }),
    followedId: 'bob',
  };

  expect(room.cursors.get('bob')).toMatchObject({ x: 10, y: 20 });

  const left = applyServerMessage(room, { id: 'bob', type: 'left' });

  expect(left.cursors.size).toBe(0);
  expect(left.followedId).toBeNull();
  expect(left.participants.map(({ id }) => id)).toStrictEqual(['me', 'carol']);
});

it('takes no place and no cursor that another board wrote in a form of its own', () => {
  const room = toRoom(
    { id: 'bob', place: '{"screen":1}', type: 'looked' },
    { cursor: { screen: 'nonsense', x: 1, y: 1 }, id: 'bob', type: 'cursor' },
  );

  expect(room.participants.find(({ id }) => id === 'bob')?.place).toBeNull();
  expect(room.cursors.size).toBe(0);
});

it('knows the version of the board, from the welcome and from each new publish', () => {
  const room = toRoom();

  expect(room.version).toBe('one');
  expect(applyServerMessage(room, { id: 'two', type: 'version' }).version).toBe('two');
});
