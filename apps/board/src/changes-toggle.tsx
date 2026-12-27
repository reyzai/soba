import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';

import { useBoard } from './board-context.ts';
import { footIconVariants } from './foot-icon-variants.ts';

interface ChangesToggleProps {
  readonly isOn: boolean;
  readonly onChange: (isOn: boolean) => void;
}

// Shows the new and the removed states alone in the lists. A board without one has no such button.
export function ChangesToggle({ isOn, onChange }: ChangesToggleProps): JSX.Element | null {
  const { changes } = useBoard();
  const count = changes?.states.size ?? 0;

  return count === 0 ? null : (
    <Tooltip>
      <TooltipTrigger
        aria-label={`New and removed ${count}`}
        aria-pressed={isOn}
        className={cn(footIconVariants(), 'px-1.5')}
        onClick={() => {
          onChange(!isOn);
        }}
      >
        <BoardIcon symbol="line.3.horizontal.decrease" />
        <span className="text-xs tabular-nums">{count}</span>
      </TooltipTrigger>

      <TooltipContent>{isOn ? 'Show all states' : 'Show new and removed states'}</TooltipContent>
    </Tooltip>
  );
}
