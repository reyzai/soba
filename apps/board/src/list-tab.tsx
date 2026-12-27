import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { TabsTrigger } from '@soba/ui/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';
import { useMemo } from 'react';

import type { SidebarList } from './sidebar-list-panel.tsx';

import { footIconVariants } from './foot-icon-variants.ts';

interface ListTabProps {
  readonly label: string;
  readonly symbol: string;
  readonly value: SidebarList;
}

// The tab of one list. The open one shows its icon at full strength, and the other one is small and quiet.
export function ListTab({ label, symbol, value }: ListTabProps): JSX.Element {
  const tab = useMemo(
    () => (
      <TabsTrigger
        aria-label={label}
        className={cn(
          footIconVariants(),
          'group/tab min-h-7 border-0 p-0 data-active:bg-transparent data-active:text-foreground data-active:shadow-none contrast-more:data-active:shadow-raised dark:data-active:bg-transparent',
        )}
        value={value}
      />
    ),
    [label, value],
  );

  return (
    <Tooltip>
      <TooltipTrigger render={tab}>
        <BoardIcon
          className="scale-80 transition-transform duration-200 group-hover/tab:scale-100 group-data-active/tab:scale-100 motion-reduce:duration-0"
          symbol={symbol}
        />
      </TooltipTrigger>

      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
