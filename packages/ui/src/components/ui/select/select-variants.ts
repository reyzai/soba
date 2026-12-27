import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const selectTriggerVariants = cva(
  cn(
    'flex w-fit items-center justify-between gap-1.5 rounded-lg border border-input bg-card pr-2 pl-2.5 whitespace-nowrap transition-colors outline-none select-none dark:bg-input/30 dark:hover:bg-input/50',
    'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-placeholder:text-muted-foreground',
    'aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
    "*:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ),
  {
    defaultVariants: { size: 'default' },

    variants: {
      size: {
        // The chevron sits 2 px inside its 20 px box, so the trigger's end padding and gap grow by 2 px.
        '2xl': 'h-12 gap-2 py-3 pr-4.5 pl-4 text-base',
        default: 'h-8 py-1.5 text-sm',
        lg: 'h-9 py-2 text-sm',
        sm: 'h-7 rounded-md py-1 text-sm',
        xl: 'h-10 px-3 py-2.5 text-sm',
        xs: 'h-5.5 gap-1 rounded-md py-0.75 pr-1.5 pl-2 text-xs',
      },
    },
  },
);
