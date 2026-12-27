import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { ToggleGroupItem } from '@soba/ui/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';

import { capsuleVariants } from './capsule-variants.ts';

const ICON_CHOICE = (
  <ToggleGroupItem className={cn(capsuleVariants({ variant: 'choice' }), 'w-8 px-0')} />
);

export interface ViewChoiceItem {
  readonly label: string;
  // The name of the icon in SF Symbols.
  readonly symbol?: string;
  readonly value: string;
}

interface ViewChoiceProps {
  readonly item: ViewChoiceItem;
}

// One choice of a segmented control. With an icon, its name is in the hint.
export function ViewChoice({ item }: ViewChoiceProps): JSX.Element {
  const { label, symbol, value } = item;

  if (symbol === undefined) {
    return (
      <ToggleGroupItem className={capsuleVariants({ variant: 'choice' })} value={value}>
        {label}
      </ToggleGroupItem>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger aria-label={label} render={ICON_CHOICE} value={value}>
        <BoardIcon symbol={symbol} />
      </TooltipTrigger>

      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
