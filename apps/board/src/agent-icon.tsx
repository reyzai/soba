import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';

// As large as the small avatar of a person. Its corners tell the two apart.
export function AgentIcon(): JSX.Element {
  return (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
      <BoardIcon className="size-3.5" symbol="terminal.fill" />
    </span>
  );
}
