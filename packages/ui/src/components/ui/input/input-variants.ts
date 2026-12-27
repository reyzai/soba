import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const inputVariants = cva(
  cn(
    'w-full min-w-0 rounded-lg border border-input bg-card py-1 transition-colors outline-none dark:bg-input/30',
    'file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground',
    'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 dark:disabled:bg-input/80',
    'aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
    // A search field draws no clear button. The browser's own one takes the system's accent colour.
    '[&::-webkit-search-cancel-button]:appearance-none',
  ),
  {
    compoundVariants: [{ size: ['default', 'lg', 'sm', 'xl'], class: 'text-sm' }],

    defaultVariants: { size: 'default' },

    variants: {
      size: {
        '2xl': 'h-12 px-4 text-base',
        default: 'h-8 px-2.5',
        lg: 'h-9 px-2.5',
        sm: 'h-7 rounded-md px-2.5',
        xl: 'h-10 px-3',
        xs: 'h-5.5 rounded-md px-2 py-0.5 text-xs',
      },
    },
  },
);
