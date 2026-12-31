import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@soba/ui/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';

import type { ChangeScope } from './change-scope.ts';

import { useBoard } from './board-context.ts';
import { toScopeLabel } from './change-filter.ts';
import { footIconVariants } from './foot-icon-variants.ts';

const EVERYTHING = 'everything';
const TRIGGER = <DropdownMenuTrigger />;

// Shows only the states that changed since a moment. A board with nothing to compare has no such menu.
export function ChangesMenu(): JSX.Element | null {
  const { changes, filter, name } = useBoard();
  const { scope, scopes, setScope } = filter;
  const count = changes?.states.size ?? 0;

  if (scopes.length === 0) {
    return null;
  }

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          aria-label={count === 0 ? 'Changes' : `Changes ${String(count)}`}
          className={cn(
            footIconVariants(),
            'px-1.5',
            scope !== null && 'bg-raised text-foreground shadow-raised',
          )}
          render={TRIGGER}
        >
          <BoardIcon symbol="line.3.horizontal.decrease" />
          {count > 0 && <span className="text-xs tabular-nums">{count}</span>}
        </TooltipTrigger>

        <TooltipContent>Show what changed</TooltipContent>
      </Tooltip>

      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuRadioGroup
          value={scope ?? EVERYTHING}
          onValueChange={(value: ChangeScope | typeof EVERYTHING) => {
            setScope(value === EVERYTHING ? null : value);
          }}
        >
          <DropdownMenuRadioItem closeOnClick value={EVERYTHING}>
            All states
          </DropdownMenuRadioItem>

          {scopes.map((item) => (
            <DropdownMenuRadioItem closeOnClick key={item} value={item}>
              {toScopeLabel(item, name)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
