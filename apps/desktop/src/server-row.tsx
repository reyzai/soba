import type { JSX } from 'react';

import type { Server, ServerStatus } from './shell.gen.ts';
import type { RowDragHandlers } from './use-row-drag.ts';

const STATUS_TEXTS = {
  accountRefused: 'No access',
  failing: 'Server fails',
  notProtected: 'Not protected',
  ready: 'Ready',
  signedOut: 'Signed out',
  teamChanged: 'Another team',
  unreachable: 'Not reachable',
} as const satisfies Record<ServerStatus, string>;

function describeStatus(server: Server, status: ServerStatus): string {
  const isLocal = server.startCommand !== null;

  return status === 'unreachable' && isLocal ? 'Not running' : STATUS_TEXTS[status];
}

const LONGEST_HOST = 32;

/** Cuts a long host at its start, because its end names its owner. */
function shortenHost(host: string): string {
  return host.length > LONGEST_HOST ? `…${host.slice(1 - LONGEST_HOST)}` : host;
}

interface ServerRowProps {
  readonly drag: RowDragHandlers;
  readonly onPick: () => void;
  readonly onShowMenu: () => void;
  readonly server: Server;
  /** It is missing until the first check ends. */
  readonly status: ServerStatus | undefined;
}

export function ServerRow({
  drag,
  onPick,
  onShowMenu,
  server,
  status,
}: ServerRowProps): JSX.Element {
  const { host } = new URL(server.address);

  return (
    <button
      className="flex min-w-0 flex-1 items-center gap-3 self-stretch pl-4 text-left -outline-offset-2 outline-accent-ring focus-visible:outline-2"
      onClick={onPick}
      onContextMenu={(event) => {
        event.preventDefault();
        onShowMenu();
      }}
      draggable
      onDragEnd={drag.handleDragEnd}
      onDragEnter={drag.handleDragEnter}
      onDragOver={drag.handleDragOver}
      onDragStart={drag.handleDragStart}
      onDrop={drag.handleDrop}
      type="button"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        {/* Until the first sign-in, the host is the name. */}
        {server.name !== host && (
          <span className="truncate text-sm font-medium">{server.name}</span>
        )}

        {/* When it is still too wide, it runs over the left edge. */}
        <span
          className="flex justify-end overflow-clip text-xs text-text-quiet first:text-sm first:font-medium first:text-text"
          title={host}
        >
          <span className="mr-auto whitespace-nowrap">{shortenHost(host)}</span>
        </span>
      </span>

      {status !== undefined && (
        <span className="flex items-center gap-1.5 text-xs text-text-quiet motion-safe:animate-appear">
          {status === 'ready' && <span className="size-1.5 rounded-full bg-ready" />}
          {describeStatus(server, status)}
        </span>
      )}
    </button>
  );
}
