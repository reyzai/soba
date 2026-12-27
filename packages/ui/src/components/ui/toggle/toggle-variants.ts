import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const toggleVariants = cva(
  cn(
    'group/toggle inline-flex items-center justify-center gap-1 rounded-lg text-sm font-medium whitespace-nowrap transition-all outline-none hover:bg-muted hover:text-foreground',
    'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
    'aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-pressed:bg-muted data-[state=on]:bg-muted dark:aria-invalid:ring-destructive/40',
    // A radio drawn as a toggle shows its checked state in the pressed look.
    'aria-checked:bg-muted',
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ),
  {
    compoundVariants: [
      {
        class: "h-5 min-w-5 gap-1 px-1.5 py-px text-xs [&_svg:not([class*='size-'])]:size-4",
        size: 'sm',
        variant: 'segmented',
      },
    ],
    defaultVariants: { size: 'default', variant: 'default' },

    variants: {
      size: {
        default:
          'h-8 min-w-8 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        lg: 'h-9 min-w-9 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        sm: cn(
          'h-7 min-w-7 rounded-md px-2.5 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5',
          "[&_svg:not([class*='size-'])]:size-3.5",
        ),
      },

      variant: {
        default: 'bg-transparent',
        outline: 'border border-input bg-transparent hover:bg-muted',
        // A pressed choice lifts off the muted track of its group.
        segmented: cn(
          'border border-transparent text-muted-foreground hover:bg-transparent',
          'aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm',
          'dark:aria-pressed:border-input dark:aria-pressed:bg-input/30 dark:aria-pressed:text-foreground',
        ),
      },
    },
  },
);
