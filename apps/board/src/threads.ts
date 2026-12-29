import type { ClientMessage } from '#server/board-messages.ts';
import type { Thread } from '#server/thread.ts';

import type { ThreadList, ThreadMessage } from './thread-list.ts';

import { changeDraft, dropDraft, listDraftNames } from './drafts.ts';
import { ExternalStore, useExternalStore } from './external-store.ts';
import { applyThreadMessage, NO_THREADS } from './thread-list.ts';

const store = new ExternalStore<ThreadList>(NO_THREADS);

// A teammate can delete a thread, so the board gives an unsent text of it back. Only its own author
// deletes a reply, so the edit of that reply goes too.
function updateDrafts(before: ThreadList, after: ThreadList): void {
  for (const thread of before.threads.values()) {
    const names = listDraftNames(thread);
    const kept = after.threads.get(thread.id);

    if (kept === undefined) {
      for (const name of names) {
        changeDraft(name, { isThreadDeleted: true });
      }
    } else {
      const keptNames = new Set(listDraftNames(kept));

      for (const name of names.filter((other) => !keptNames.has(other))) {
        dropDraft(name);
      }
    }
  }
}

function updateList(message: ThreadMessage): void {
  const before = store.state;
  const after = applyThreadMessage(before, message);

  if (after !== before) {
    store.update(after);
    updateDrafts(before, after);
  }
}

// For another board, whose threads the server tells next.
export function clearThreads(): void {
  store.update(NO_THREADS);
}

// Keeps the threads as the server tells them, and answers what to ask the server next.
export function takeThreadMessage(message: ThreadMessage): ClientMessage | undefined {
  updateList(message);

  if (message.type === 'welcome') {
    return { after: null, type: 'read-threads' };
  }

  return message.type === 'threads' && message.next !== null
    ? { after: message.next, type: 'read-threads' }
    : undefined;
}

// Takes the answer of a request. With an open connection the board has its own, newer copy.
export function takeThreadAnswer(thread: Thread, isConnected: boolean): void {
  if (!isConnected || !store.state.threads.has(thread.id)) {
    updateList({ thread, type: 'thread' });
  }
}

export function readThreads(): ThreadList['threads'] {
  return store.state.threads;
}

// Whether the server told every thread of the board since the connection opened.
export function useAreThreadsRead(): boolean {
  return useExternalStore(store, ({ readTo }) => readTo === Number.POSITIVE_INFINITY);
}

// Returns the end of the watch.
export function watchUnreadThreads(onChange: () => void): () => void {
  let { unreadIds } = store.state;

  return store.subscribe(() => {
    if (store.state.unreadIds !== unreadIds) {
      ({ unreadIds } = store.state);
      onChange();
    }
  });
}

export function useUnreadThreadIds(): ThreadList['unreadIds'] {
  return useExternalStore(store, ({ unreadIds }) => unreadIds);
}

export function useThreads(): ThreadList['threads'] {
  return useExternalStore(store, ({ threads }) => threads);
}
