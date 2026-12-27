import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const buttonVariants = cva(
  cn(
    'group/button inline-flex shrink-0 items-center justify-center rounded-lg border bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
    'not-aria-[haspopup]:active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ),
  {
    defaultVariants: { size: 'default', variant: 'default' },

    variants: {
      size: {
        '2xl': "h-12 gap-2 px-4 text-lg [&_svg:not([class*='size-'])]:size-5",
        default: 'h-8 gap-1.5 px-2.5',
        icon: 'size-8',
        'icon-2xl': "size-12 [&_svg:not([class*='size-'])]:size-5",
        'icon-lg': 'size-9',
        'icon-sm': 'size-7 rounded-md',
        'icon-xl': 'size-10',
        'icon-xs': "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        lg: 'h-9 gap-1.5 px-2.5',
        sm: 'h-7 gap-1.5 rounded-md px-2.5 text-paragraph-0-8rem',
        xl: 'h-10 gap-1.5 px-3 text-base',
        xs: "h-6 gap-1.5 rounded-md px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
      },

      variant: {
        default: 'border-transparent bg-primary text-primary-foreground hover:bg-primary/80',
        destructive:
          'border-transparent bg-destructive/10 text-destructive hover:bg-destructive/13 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:text-destructive-foreground dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40',
        ghost:
          'border-transparent hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50',
        link: 'border-transparent text-foreground hover:underline',
        outline:
          'border-border bg-card text-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50',
        secondary:
          'border-transparent bg-secondary text-secondary-foreground hover:bg-secondary-hover aria-expanded:bg-secondary aria-expanded:text-secondary-foreground',
      },
    },
  },
);
