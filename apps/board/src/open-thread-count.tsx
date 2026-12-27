import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';

import { toStateHref } from './place.ts';
import { useThreads } from './threads.ts';

interface OpenThreadCountProps {
  // The links to the states whose threads count.
  readonly stateHrefs: readonly string[];
}

// How many open threads a row of the sidebar holds. A row without one shows nothing.
export function OpenThreadCount({ stateHrefs }: OpenThreadCountProps): JSX.Element | null {
  const threads = useThreads();
  const hrefs = new Set(stateHrefs);

  const count = [...threads.values()].filter(
    ({ place, status }) =>
      status === 'open' && place !== null && hrefs.has(toStateHref(place.screen, place.state)),
  ).length;

  return count === 0 ? null : (
    <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-foreground tabular-nums">
      <BoardIcon symbol="bubble.left" className="size-3.5" />
      {count}
      <span className="sr-only">{count === 1 ? ' open comment' : ' open comments'}</span>
    </span>
  );
}
