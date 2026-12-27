import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const badgeVariants = cva(
  cn(
    'relative inline-flex w-fit shrink-0 items-center justify-center rounded-full border border-transparent font-medium whitespace-nowrap transition-shadow outline-none',
    'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-3',
  ),
  {
    compoundVariants: [
      {
        variant: ['focus', 'info', 'success', 'warning'],
        class: 'text-primary-foreground dark:text-white',
      },
      {
        variant: [
          'outline',
          'primary-outline',
          'destructive-outline',
          'focus-outline',
          'info-outline',
          'success-outline',
          'warning-outline',
          'invert-outline',
        ],
        class: 'border-border bg-background',
      },
      {
        variant: [
          'primary-outline',
          'destructive-outline',
          'focus-outline',
          'info-outline',
          'success-outline',
          'warning-outline',
          'invert-outline',
        ],
        class: 'dark:bg-input/30',
      },
    ],

    defaultVariants: { size: 'default', variant: 'default' },

    variants: {
      size: {
        xs: 'h-4 min-w-4 gap-1 px-1.5 text-xs [&_svg:not([class*=size-])]:size-2.5',
        sm: 'h-4.5 min-w-4.5 gap-1 px-2 py-px text-xs',
        default: 'h-5 min-w-5 gap-1 px-2 py-0.5 text-xs',
        lg: 'h-6 min-w-6 gap-1 px-2.5 py-1 text-xs',
        xl: 'h-7 min-w-7 gap-1.5 px-3 py-1 text-sm [&_svg:not([class*=size-])]:size-4',
      },

      variant: {
        default: 'bg-primary text-primary-foreground',
        secondary: 'bg-secondary text-secondary-foreground',
        outline: 'text-foreground dark:bg-transparent',
        // On the page, a tint of 15% gives the text a contrast of only 4.40:1.
        destructive: 'bg-destructive/10 text-destructive dark:bg-destructive/15',
        focus: 'bg-focus',
        info: 'bg-info',
        success: 'bg-success',
        warning: 'bg-warning',
        invert: 'bg-invert text-invert-foreground',
        'primary-light':
          'border-primary/10 bg-primary/10 text-primary dark:border-primary/25 dark:bg-primary/15',
        'destructive-light':
          'border-destructive/15 bg-destructive/10 text-destructive-foreground dark:border-destructive/25 dark:bg-destructive/15',
        'focus-light':
          'border-focus/15 bg-focus/10 text-focus-foreground dark:border-focus/25 dark:bg-focus/15',
        'info-light':
          'border-info/15 bg-info/10 text-info-foreground dark:border-info/25 dark:bg-info/15',
        'success-light':
          'border-success/15 bg-success/10 text-success-foreground dark:border-success/25 dark:bg-success/15',
        'warning-light':
          'border-warning/15 bg-warning/10 text-warning-foreground dark:border-warning/25 dark:bg-warning/15',
        'invert-light':
          'border-invert/15 bg-invert/10 text-foreground dark:border-invert/45 dark:bg-invert/35 dark:text-invert-foreground',
        'primary-outline': 'text-foreground',
        'destructive-outline': 'text-destructive',
        'focus-outline': 'text-focus dark:text-focus-foreground',
        'info-outline': 'text-info dark:text-info-foreground',
        'success-outline': 'text-success dark:text-success-foreground',
        'warning-outline': 'text-warning-foreground',
        'invert-outline': 'text-foreground dark:text-invert-foreground',
      },
    },
  },
);
