import type { ReactElement } from 'react';

import { Separator as SeparatorPrimitive } from '@base-ui/react/separator';

import { cn } from '#lib/utils';

type SeparatorProps = SeparatorPrimitive.Props;

export function Separator({
  children,
  className,
  orientation = 'horizontal',
  ...props
}: SeparatorProps): ReactElement {
  if (children === undefined) {
    return (
      <SeparatorPrimitive
        data-slot="separator"
        {...props}
        className={cn(
          'shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch',
          className,
        )}
        orientation={orientation}
      />
    );
  }

  return (
    <SeparatorPrimitive
      data-slot="separator"
      {...props}
      className={cn('flex w-full items-center gap-2 text-xs text-muted-foreground', className)}
      orientation="horizontal"
    >
      <span aria-hidden className="h-px flex-1 bg-border" />
      {children}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </SeparatorPrimitive>
  );
}
