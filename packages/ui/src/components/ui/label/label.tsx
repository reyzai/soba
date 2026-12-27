import type { ComponentProps, ReactElement } from 'react';

import { cn } from '#lib/utils';

export function Label({ className, ...props }: ComponentProps<'label'>): ReactElement {
  return (
    <label
      data-slot="label"
      {...props}
      className={cn(
        'flex items-center gap-2 text-sm font-medium select-none',
        'group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
        className,
      )}
    />
  );
}
