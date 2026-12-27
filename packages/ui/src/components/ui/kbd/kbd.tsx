import type { ComponentProps, ReactElement } from 'react';

import { cn } from '#lib/utils';

type KbdProps = ComponentProps<'kbd'>;

export function Kbd({ className, ...props }: KbdProps): ReactElement {
  return (
    <kbd
      {...props}
      className={cn(
        'pointer-events-none inline-flex h-5 w-fit min-w-5 items-center justify-center gap-1 rounded-sm bg-muted px-1 font-sans text-xs font-normal text-muted-foreground select-none',
        'in-data-[slot=tooltip-content]:bg-background/20 in-data-[slot=tooltip-content]:text-background dark:in-data-[slot=tooltip-content]:bg-background/10',
        "[&_svg:not([class*='size-'])]:size-3",
        className,
      )}
      data-slot="kbd"
    />
  );
}

export function KbdGroup({ className, ...props }: KbdProps): ReactElement {
  return (
    <kbd
      {...props}
      className={cn('inline-flex items-center gap-1', className)}
      data-slot="kbd-group"
    />
  );
}
