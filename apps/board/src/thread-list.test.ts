import { expect, it } from 'vitest';

import type { ServerMessage } from '#server/board-messages.ts';
import type { Thread } from '#server/thread.ts';

import type { ThreadList } from './thread-list.ts';

import { applyThreadMessage, NO_THREADS } from './thread-list.ts';

const FIRST = 1;
const SECOND = 2;
const THIRD = 3;

const WELCOME: ServerMessage = {
  id: 'me',
  isShareRunning: false,
  participants: [],
  textEdits: [],
  textLocks: [],
  type: 'welcome',
  version: null,
};

function toThread(id: number, text = 'Wrong colour'): Thread {
  const author = {
    id: 'bob',
    isAgent: false,
    kind: 'person',
    name: 'Bob',
  } as const;

  const createdAt = '2026-12-27T01:00:00.000Z';

  return {
    anchor: null,
    comments: [{ author, createdAt, editedAt: null, id, text }],
    id,
    place: JSON.stringify({ screen: 'Settings / Members', state: 'Loading', view: null }),
    point: { x: 10, y: 20 },
    status: 'open',
  };
}

function toPage(ids: readonly number[], next: number | null): ServerMessage {
  return { next, threads: ids.map((id) => toThread(id)), type: 'threads' };
}

function toList(...messages: readonly ServerMessage[]): ThreadList {
  let list = NO_THREADS;

  for (const message of messages) {
    list = applyThreadMessage(list, message);
  }

  return list;
}

function listTexts({ threads }: ThreadList): Record<string, string | undefined> {
  return Object.fromEntries([...threads].map(([id, { comments }]) => [id, comments[0]?.text]));
}

it('puts the pages of the server together', () => {
  const list = toList(WELCOME, toPage([FIRST, SECOND], SECOND), toPage([THIRD], null));

  expect([...list.threads.keys()]).toStrictEqual([FIRST, SECOND, THIRD]);
});

it('takes a thread that changed in place of the one it had', () => {
  const change: ServerMessage = { thread: toThread(FIRST, 'Wrong size'), type: 'thread' };

  const list = toList(WELCOME, toPage([FIRST], null), change);

  expect(listTexts(list)).toStrictEqual({ [FIRST]: 'Wrong size' });
});

it('drops a deleted thread', () => {
  const deletion: ServerMessage = { id: FIRST, type: 'thread-deleted' };

  const list = toList(WELCOME, toPage([FIRST, SECOND], null), deletion);

  expect(listTexts(list)).toStrictEqual({
    [SECOND]: 'Wrong colour',
  });
});

it('keeps its threads through a lost connection, and drops those that were deleted meanwhile', () => {
  const before = toList(WELCOME, toPage([FIRST, SECOND, THIRD], null), WELCOME);

  expect([...before.threads.keys()]).toStrictEqual([FIRST, SECOND, THIRD]);

  const firstPage = applyThreadMessage(before, toPage([FIRST], SECOND));

  expect([...firstPage.threads.keys()]).toStrictEqual([THIRD, FIRST]);

  const lastPage = applyThreadMessage(firstPage, toPage([THIRD], null));

  expect([...lastPage.threads.keys()].toSorted((one, other) => one - other)).toStrictEqual([
    FIRST,
    THIRD,
  ]);
});

it('knows which threads wait for the person, through a change and a new connection', () => {
  const page: ServerMessage = {
    next: null,
    threads: [toThread(FIRST), toThread(SECOND)],
    type: 'threads',
    unreadThreadIds: [FIRST],
  };

  const read: ServerMessage = { thread: toThread(FIRST), type: 'thread' };
  const mention: ServerMessage = { isUnread: true, thread: toThread(SECOND), type: 'thread' };
  const deletion: ServerMessage = { id: FIRST, type: 'thread-deleted' };

  expect([...toList(WELCOME, page).unreadIds]).toStrictEqual([FIRST]);
  expect([...toList(WELCOME, page, read, mention).unreadIds]).toStrictEqual([SECOND]);
  expect([...toList(WELCOME, page, deletion).unreadIds]).toStrictEqual([]);
  expect([...toList(WELCOME, page, mention, WELCOME, page).unreadIds]).toStrictEqual([FIRST]);
});

it('keeps a thread whose place it cannot read', () => {
  const thread = { ...toThread(FIRST), place: 'an older form' };

  expect(toList(WELCOME, { thread, type: 'thread' }).threads.get(FIRST)?.place).toBeNull();
});
