import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import type { Server, ServerStatus } from './shell.gen.ts';

import { checkServer } from './shell.ts';

type Statuses = Readonly<Partial<Record<string, ServerStatus>>>;

// The state of each server, by its address. It reads them again when the window gets the focus.
export function useServerStatuses(servers: readonly Server[]): Statuses {
  const [statuses, setStatuses] = useState<Statuses>({});

  const readStatuses = useEffectEvent(() => {
    for (const server of servers) {
      startTransition(async () => {
        const status = await checkServer(server);

        setStatuses((known) => ({ ...known, [server.address]: status }));
      });
    }
  });

  useEffect(() => {
    const untilUnmount = new AbortController();

    readStatuses();
    globalThis.addEventListener('focus', readStatuses, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, []);

  return statuses;
}
