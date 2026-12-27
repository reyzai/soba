import type { JSX } from 'react';

import type { Server } from './shell.gen.ts';

import { ServerRow } from './server-row.tsx';
import { useServerStatuses } from './use-server-statuses.ts';

interface ServerListProps {
  readonly onPick: (server: Server) => void;
  readonly rowHeight: number;
  readonly servers: readonly Server[];
}

export function ServerList({ onPick, rowHeight, servers }: ServerListProps): JSX.Element {
  const statuses = useServerStatuses(servers);

  return (
    <ul className="w-full divide-y divide-divider overflow-y-auto overscroll-contain rounded-2xl bg-raised shadow-raised">
      {servers.map((server) => (
        <li key={server.address}>
          <ServerRow
            height={rowHeight}
            server={server}
            status={statuses[server.address]}
            onPick={() => {
              onPick(server);
            }}
          />
        </li>
      ))}
    </ul>
  );
}
