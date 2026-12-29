import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';
import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { TabsTrigger } from '@soba/ui/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';
import { useMemo } from 'react';

import type { SidebarList } from './sidebar-list-panel.tsx';

import { footIconVariants } from './foot-icon-variants.ts';
import { toShownCount } from './shown-count.ts';

interface ListTabProps {
  // What waits in the list. None shows no number.
  readonly count?: number;
  readonly label: string;
  readonly symbol: string;
  readonly value: SidebarList;
}

// The tab of one list. The open one shows its icon at full strength, and the others are small and quiet.
export function ListTab({ count = 0, label, symbol, value }: ListTabProps): JSX.Element {
  const tab = useMemo(
    () => (
      <TabsTrigger
        aria-label={count > 0 ? `${label}, ${count} unread` : label}
        className={cn(
          footIconVariants(),
          'group/tab relative min-h-7 border-0 p-0 data-active:bg-transparent data-active:text-foreground data-active:shadow-none contrast-more:data-active:shadow-raised dark:data-active:bg-transparent',
        )}
        value={value}
      />
    ),
    [count, label, value],
  );

  return (
    <Tooltip>
      <TooltipTrigger render={tab}>
        <BoardIcon
          className="scale-80 transition-transform duration-200 group-hover/tab:scale-100 group-data-active/tab:scale-100 motion-reduce:duration-0"
          symbol={symbol}
        />

        {count > 0 && (
          <Badge className="absolute -top-0.5 left-4 min-w-4 px-0.5 tabular-nums" size="xs">
            {toShownCount(count)}
          </Badge>
        )}
      </TooltipTrigger>

      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
