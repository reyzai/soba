import type { ServerMessage } from '#server/board-messages.ts';
import type { Thread } from '#server/thread.ts';

import type { BoardThread } from './board-thread.ts';

import { toBoardThread } from './board-thread.ts';

// A connection starts with `welcome`. The people of it matter to the room alone.
export type ThreadMessage = ServerMessage | { readonly type: 'welcome' };

export interface ThreadList {
  // The answer of an earlier request can still bring one of these. The server gives no ID twice.
  readonly deletedIds: ReadonlySet<number>;
  // The last ID that the server read out since the connection opened.
  readonly readTo: number;
  readonly threads: ReadonlyMap<number, BoardThread>;
  // The threads with a comment that concerns this person since they looked at it.
  readonly unreadIds: ReadonlySet<number>;
}

export const NO_THREADS: ThreadList = {
  deletedIds: new Set(),
  readTo: 0,
  threads: new Map(),
  unreadIds: new Set(),
};

function addThreads(
  threads: ReadonlyMap<number, BoardThread>,
  added: readonly Thread[],
): ReadonlyMap<number, BoardThread> {
  return new Map([
    ...threads,
    ...added.map((thread) => [thread.id, toBoardThread(thread)] as const),
  ]);
}

// Each connection reads all threads again, page by page. A thread that its page does not have was
// deleted. The threads of the connection before stay until then, so an open one never closes.
export function applyThreadMessage(list: ThreadList, message: ThreadMessage): ThreadList {
  switch (message.type) {
    case 'thread': {
      const { isUnread = false, thread } = message;
      const id = new Set([thread.id]);

      return list.deletedIds.has(thread.id)
        ? list
        : {
            ...list,
            threads: addThreads(list.threads, [thread]),
            unreadIds: isUnread ? list.unreadIds.union(id) : list.unreadIds.difference(id),
          };
    }

    case 'thread-deleted': {
      return {
        ...list,
        deletedIds: new Set(list.deletedIds).add(message.id),
        threads: new Map([...list.threads].filter(([id]) => id !== message.id)),
        unreadIds: list.unreadIds.difference(new Set([message.id])),
      };
    }

    case 'threads': {
      const readTo = message.next ?? Number.POSITIVE_INFINITY;
      const others = [...list.threads].filter(([id]) => id <= list.readTo || id > readTo);
      const otherIds = new Set(others.map(([id]) => id));

      return {
        ...list,
        readTo,
        threads: addThreads(new Map(others), message.threads),
        unreadIds: list.unreadIds.intersection(otherIds).union(new Set(message.unreadThreadIds)),
      };
    }

    case 'welcome': {
      return { ...list, readTo: 0 };
    }

    case 'agent-runs':
    case 'changes':
    case 'cursor':
    case 'followed':
    case 'following':
    case 'invited':
    case 'joined':
    case 'left':
    case 'looked':
    case 'text-edits':
    case 'text-locks':

    // Falls through
    case 'version': {
      break;
    }

    // No default
  }

  return list;
}
