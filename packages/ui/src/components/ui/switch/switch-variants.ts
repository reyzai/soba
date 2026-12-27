import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const switchVariants = cva(
  cn(
    'peer group/switch relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-all outline-none after:absolute after:-inset-x-3 after:-inset-y-2',
    'group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
    'aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
    'data-checked:bg-primary data-unchecked:bg-input dark:data-unchecked:bg-input/80',
    'data-disabled:cursor-not-allowed data-disabled:opacity-50',
  ),
  {
    defaultVariants: { size: 'default' },

    variants: {
      size: {
        default: 'h-4.5 w-8',
        sm: 'h-3.5 w-6',
      },
    },
  },
);

export const switchThumbVariants = cva(
  cn(
    'pointer-events-none block rounded-full bg-primary-foreground ring-0 transition-transform data-unchecked:translate-x-0',
    // The dark thumb needs 3:1 on the unchecked track.
    'dark:data-unchecked:bg-foreground',
  ),
  {
    defaultVariants: { size: 'default' },

    variants: {
      // A checked thumb moves the track width less its own width and the 1 px border on each side.
      size: {
        default: 'size-4 data-checked:translate-x-3.5',
        sm: 'size-3 data-checked:translate-x-2.5',
      },
    },
  },
);
