import type { JSX, ReactNode } from 'react';

import { PopoverTrigger } from '@soba/ui/components/ui/popover';
import { cn } from '@soba/ui/lib/utils';

interface PinTriggerProps {
  readonly children: ReactNode;
  readonly label: string;
}

// The pin itself. Its corner stands on its point.
export function PinTrigger({ children, label }: PinTriggerProps): JSX.Element {
  return (
    <PopoverTrigger
      aria-label={label}
      className={cn(
        'nodrag nopan pointer-events-auto absolute bottom-0 left-0 flex cursor-pointer rounded-full rounded-bl-xs',
        'bg-popover p-0.5 shadow-md ring-1 ring-foreground/15 transition-shadow outline-none hover:shadow-lg focus-visible:ring-3 focus-visible:ring-ring aria-expanded:ring-2 aria-expanded:ring-foreground',
      )}
    >
      {children}
    </PopoverTrigger>
  );
}
