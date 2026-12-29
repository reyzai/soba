import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import type { InboxItem } from '#server/inbox.ts';

import { INBOX } from '#server/inbox.ts';

import { useBoard } from './board-context.ts';
import { useAreThreadsRead, useUnreadThreadIds, watchUnreadThreads } from './threads.ts';

const REFRESH_EVERY_MS = 60_000;

// The server saves the unread threads of a board some seconds after a change.
const WAIT_AFTER_CHANGE_MS = 8000;

// Null when the server gave no answer.
async function readInbox(): Promise<readonly InboxItem[] | null> {
  try {
    const response = await fetch('/api/inbox', { redirect: 'manual' });

    return response.ok ? INBOX.parse(await response.json()).items : null;
  } catch {
    return null;
  }
}

// What concerns this person on every board of the server.
export function useInbox(): readonly InboxItem[] {
  const { name: openBoard } = useBoard();
  const hasServer = openBoard !== undefined;
  const [items, setItems] = useState<readonly InboxItem[]>([]);
  const unreadIds = useUnreadThreadIds();
  const areThreadsRead = useAreThreadsRead();

  const refresh = useEffectEvent(() => {
    if (document.visibilityState === 'visible') {
      startTransition(async () => {
        const read = await readInbox();

        if (read !== null) {
          setItems(read);
        }
      });
    }
  });

  useEffect(() => {
    if (!hasServer) {
      return undefined;
    }

    const untilUnmount = new AbortController();
    const { signal } = untilUnmount;

    function onTime(): void {
      refresh();
    }

    let wait: ReturnType<typeof setTimeout> | undefined = undefined;

    const endWatch = watchUnreadThreads(() => {
      clearTimeout(wait);
      wait = setTimeout(onTime, WAIT_AFTER_CHANGE_MS);
    });

    const timer = setInterval(onTime, REFRESH_EVERY_MS);

    onTime();
    globalThis.addEventListener('focus', onTime, { signal });
    document.addEventListener('visibilitychange', onTime, { signal });

    return (): void => {
      clearInterval(timer);
      clearTimeout(wait);
      endWatch();
      untilUnmount.abort();
    };
  }, [hasServer]);

  // The open board knows at once what the person looked at.
  return items.filter(
    ({ board, threadId }) => board !== openBoard || !areThreadsRead || unreadIds.has(threadId),
  );
}
