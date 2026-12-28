import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Spinner } from '@soba/ui/components/ui/spinner';

import type { AgentRun } from './agent-runs.ts';

interface RunIconProps {
  readonly className: string;
  readonly status: AgentRun['status'];
}

// It turns only while the agent works.
export function RunIcon({ className, status }: RunIconProps): JSX.Element {
  if (status === 'starting' || status === 'working') {
    return <Spinner aria-hidden className={className} />;
  }

  return (
    <BoardIcon
      className={className}
      symbol={status === 'failed' ? 'exclamationmark.triangle' : 'terminal.fill'}
    />
  );
}
