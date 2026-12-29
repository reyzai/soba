import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Spinner } from '@soba/ui/components/ui/spinner';

import type { ThreadRun } from './describe-run.ts';

interface RunIconProps {
  readonly className: string;
  readonly icon: ThreadRun['icon'];
}

// It turns only while the agent works.
export function RunIcon({ className, icon }: RunIconProps): JSX.Element {
  if (icon === 'work') {
    return <Spinner aria-hidden className={className} />;
  }

  return (
    <BoardIcon
      className={className}
      symbol={icon === 'fault' ? 'exclamationmark.triangle' : 'terminal.fill'}
    />
  );
}
