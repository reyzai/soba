import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';

interface PressErrorMarkProps {
  readonly error: string;
}

// After the first empty line, the error lists the whole page.
function readReason(error: string): string {
  return error.split(/\n\s*\n/u)[0]?.trim() ?? '';
}

// Says that the page stands before the state of its story, because a press failed.
export function PressErrorMark({ error }: PressErrorMarkProps): JSX.Element {
  const reason = readReason(error);

  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={`A press in this story failed. ${reason}`}
        className="nopan flex shrink-0 rounded-sm text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <BoardIcon symbol="exclamationmark.triangle" />
      </TooltipTrigger>

      <TooltipContent className="max-w-80 flex-col items-start gap-1">
        <span className="font-medium">A press in this story failed</span>
        <span className="line-clamp-4 wrap-anywhere">{reason}</span>
      </TooltipContent>
    </Tooltip>
  );
}
