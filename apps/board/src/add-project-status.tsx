import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Spinner } from '@soba/ui/components/ui/spinner';

import { SignedOutStatus } from './signed-out-status.tsx';

export type SetupPhase = 'changed' | 'offline' | 'signed-out' | 'start' | 'waiting';

interface AddProjectStatusProps {
  readonly phase: SetupPhase;
  readonly serverName: string;
}

// What the sheet knows about the first board. It is silent until the person copied something.
export function AddProjectStatus({ phase, serverName }: AddProjectStatusProps): JSX.Element {
  return (
    <output className="flex min-w-0 flex-1 items-start gap-2">
      {phase === 'waiting' && (
        <>
          <Spinner className="mt-0.5 shrink-0 text-muted-foreground" />

          <p>
            Waiting for the first board…
            <span className="block text-xs text-muted-foreground">
              You can close this. The project appears in the menu by itself.
            </span>
          </p>
        </>
      )}

      {phase === 'offline' && (
        <>
          <BoardIcon className="mt-0.5 size-4 shrink-0" symbol="exclamationmark.triangle" />

          <p>
            No connection to <bdi>{serverName}</bdi>.
            <span className="block text-xs text-muted-foreground">Soba tries again by itself.</span>
          </p>
        </>
      )}

      {phase === 'signed-out' && <SignedOutStatus />}

      {phase === 'changed' && (
        <p>
          You changed the ID.
          <span className="block text-xs text-muted-foreground">Copy the new text again.</span>
        </p>
      )}
    </output>
  );
}
