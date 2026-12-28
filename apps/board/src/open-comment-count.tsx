import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';

interface OpenCommentCountProps {
  readonly count: number | undefined;
}

export function OpenCommentCount({ count = 0 }: OpenCommentCountProps): JSX.Element | null {
  return count === 0 ? null : (
    <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-foreground tabular-nums">
      <BoardIcon className="size-3.5" symbol="bubble.left" />
      {count}
      <span className="sr-only">{count === 1 ? ' open comment' : ' open comments'}</span>
    </span>
  );
}
