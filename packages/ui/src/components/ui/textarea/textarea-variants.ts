import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const textareaVariants = cva(
  cn(
    'flex field-sizing-content w-full rounded-lg border border-input bg-card shadow-xs transition-colors outline-none dark:bg-input/30',
    'placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 dark:disabled:bg-input/80',
    'aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
  ),
  {
    compoundVariants: [{ size: ['default', 'lg', 'sm', 'xl'], class: 'text-sm' }],

    defaultVariants: { size: 'default' },

    variants: {
      size: {
        '2xl': 'min-h-24 px-4 py-3 text-base',
        default: 'min-h-19 p-2',
        lg: 'min-h-20 px-2.5 py-2',
        sm: 'min-h-17 px-2.5 py-1.5',
        xl: 'min-h-21 px-3 py-2.5',
        xs: 'min-h-16 px-2 py-1 text-xs',
      },
    },
  },
);
