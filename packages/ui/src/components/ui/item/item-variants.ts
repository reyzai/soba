import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const itemVariants = cva(
  cn(
    'group/item flex w-full flex-wrap items-center rounded-lg border text-sm transition-colors duration-100 outline-none',
    'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [a]:hover:bg-muted [button]:hover:enabled:bg-accent/60',
    'aria-disabled:pointer-events-none aria-disabled:opacity-50',
  ),
  {
    compoundVariants: [
      { size: ['default', 'sm'], class: 'gap-2.5 px-3 py-2.5' },
      // A row without a line gives its border no height.
      { variant: ['default', 'flush', 'muted'], class: 'border-0' },
      // A flush row lines up with the content around it, so it keeps no padding at its sides.
      { variant: 'flush', class: 'px-0' },
    ],
    defaultVariants: { size: 'default', variant: 'default' },

    variants: {
      size: {
        default: '',
        sm: '',
        xs: 'gap-2 px-2.5 py-2 in-data-[slot=dropdown-menu-content]:p-0',
      },

      variant: {
        default: 'border-transparent',
        outline: 'border-border bg-card',
        muted: 'border-transparent bg-muted/50',
        flush: 'rounded-none',
      },
    },
  },
);

export const itemMediaVariants = cva(
  cn(
    'flex shrink-0 items-center justify-center gap-2 [&_svg]:pointer-events-none',
    'group-has-data-[slot=item-description]/item:translate-y-0.5 group-has-data-[slot=item-description]/item:self-start',
  ),
  {
    defaultVariants: { variant: 'default' },

    variants: {
      variant: {
        default: 'bg-transparent',
        icon: "[&_svg:not([class*='size-'])]:size-4",
        image: cn(
          'size-10 overflow-hidden rounded-sm [&_img]:size-full [&_img]:object-cover',
          'group-data-[size=sm]/item:size-8 group-data-[size=xs]/item:size-6',
        ),
      },
    },
  },
);
