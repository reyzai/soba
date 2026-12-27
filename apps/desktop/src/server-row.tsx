import type { JSX } from 'react';

import type { Server, ServerStatus } from './shell.gen.ts';

const STATUS_TEXTS = {
  accountRefused: 'No access',
  failing: 'Server fails',
  ready: 'Ready',
  signedOut: 'Signed out',
  unreachable: 'Not reachable',
} as const satisfies Record<ServerStatus, string>;

function describeStatus(server: Server, status: ServerStatus): string {
  const isLocal = server.startCommand !== null;

  return status === 'unreachable' && isLocal ? 'Not running' : STATUS_TEXTS[status];
}

interface ServerRowProps {
  // The app makes room for as many rows of this height in the window.
  readonly height: number;
  readonly onPick: () => void;
  readonly server: Server;
  /** It is missing until the first check ends. */
  readonly status: ServerStatus | undefined;
}

export function ServerRow({ height, onPick, server, status }: ServerRowProps): JSX.Element {
  return (
    <button
      className="flex w-full items-center gap-3 px-4 text-left -outline-offset-2 outline-accent-ring hover:bg-hover focus-visible:outline-2"
      onClick={onPick}
      style={{ height }}
      type="button"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{server.name}</span>
        <span className="truncate text-xs text-text-quiet">{new URL(server.address).host}</span>
      </span>

      {status !== undefined && (
        <span className="flex items-center gap-1.5 text-xs text-text-quiet motion-safe:animate-appear">
          {status === 'ready' && <span className="size-1.5 rounded-full bg-ready" />}
          {describeStatus(server, status)}
        </span>
      )}

      <span aria-hidden className="-mr-1.5 size-5 bg-text-quiet mask-chevron-right" />
    </button>
  );
}
