import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactElement } from 'react';

import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

// The media stands 16 px over the title.
const emptyMediaVariants = cva(
  'mb-4 flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    defaultVariants: { variant: 'default' },

    variants: {
      variant: {
        default: 'bg-transparent',
        icon: "size-8 rounded-lg bg-muted text-foreground [&_svg:not([class*='size-'])]:size-4",
      },
    },
  },
);

export function Empty({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="empty"
      {...props}
      className={cn(
        'flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-4 rounded-xl border-dashed p-6 text-center text-balance',
        className,
      )}
    />
  );
}

export function EmptyHeader({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="empty-header"
      {...props}
      className={cn('flex max-w-sm flex-col items-center', className)}
    />
  );
}

export function EmptyMedia({
  className,
  variant = 'default',
  ...props
}: ComponentProps<'div'> & VariantProps<typeof emptyMediaVariants>): ReactElement {
  return (
    <div
      data-slot="empty-icon"
      {...props}
      className={cn(emptyMediaVariants({ className, variant }))}
      data-variant={variant}
    />
  );
}

export function EmptyTitle({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="empty-title"
      {...props}
      className={cn('font-heading text-sm font-medium', className)}
    />
  );
}

export function EmptyDescription({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="empty-description"
      {...props}
      className={cn(
        'text-sm leading-relaxed text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary',
        className,
      )}
    />
  );
}

export function EmptyContent({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="empty-content"
      {...props}
      className={cn(
        'flex w-full max-w-sm min-w-0 flex-col items-center gap-2.5 text-sm text-balance',
        className,
      )}
    />
  );
}
