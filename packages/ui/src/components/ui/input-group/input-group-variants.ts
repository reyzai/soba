import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const inputGroupVariants = cva(
  cn(
    'group/input-group relative flex w-full min-w-0 items-center rounded-lg border border-input bg-card transition-colors outline-none dark:bg-input/30',
    'in-data-[slot=combobox-content]:focus-within:border-inherit in-data-[slot=combobox-content]:focus-within:ring-0',
    'has-[[data-slot=input-group-control]:disabled]:bg-input/50 has-[[data-slot=input-group-control]:disabled]:opacity-50 dark:has-[[data-slot=input-group-control]:disabled]:bg-input/80',
    'has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-3 has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50',
    'has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-3 has-[[data-slot][aria-invalid=true]]:ring-destructive/20 dark:has-[[data-slot][aria-invalid=true]]:ring-destructive/40',
    'has-[>[data-align=block-end]]:h-auto has-[>[data-align=block-end]]:flex-col has-[>[data-align=block-start]]:h-auto has-[>[data-align=block-start]]:flex-col has-[>textarea]:h-auto',
    // An inline addon carries the space between itself and the control, so the control drops its padding on that side.
    'has-[>[data-align=block-end]]:[&>input]:pt-3 has-[>[data-align=block-start]]:[&>input]:pb-3 has-[>[data-align=inline-end]]:[&>input]:pr-0 has-[>[data-align=inline-start]]:[&>input]:pl-0',
  ),
  {
    defaultVariants: { size: 'default' },

    variants: {
      size: {
        '2xl': 'h-12',
        default: 'h-8',
        lg: 'h-9',
        sm: 'h-7 rounded-md',
        xl: 'h-10',
        xs: 'h-5.5 rounded-md',
      },
    },
  },
);

export const inputGroupAddonVariants = cva(
  cn(
    'flex h-auto cursor-text items-center justify-center gap-2 py-1.5 text-muted-foreground select-none',
    "[&>svg:not([class*='size-'])]:size-4 group-data-[size=xs]/input-group:[&>svg:not([class*='size-'])]:size-3",
    '**:data-[slot=kbd]:bg-muted-foreground/3',
    'text-sm group-data-[size=2xl]/input-group:text-base group-data-[size=xs]/input-group:text-xs',
  ),
  {
    compoundVariants: [
      {
        align: ['block-end', 'block-start'],

        class: cn(
          'w-full justify-start px-2.5',
          'group-data-[size=2xl]/input-group:px-4 group-data-[size=xl]/input-group:px-3 group-data-[size=xs]/input-group:px-2',
        ),
      },
    ],

    defaultVariants: { align: 'inline-start' },

    variants: {
      // A text addon sits at the input padding, and an icon 2 px further in. A button sits 4 px
      // and a key hint 6 px from the edge. An `icon-xs` button is a 20 px box
      // around an icon, so it sits at the input padding.
      align: {
        'block-end': 'order-last pb-2 group-has-[>input]/input-group:pb-2 [.border-t]:pt-2',
        'block-start': 'order-first pt-2 group-has-[>input]/input-group:pt-2 [.border-b]:pb-2',

        'inline-end': cn(
          'order-last pr-2.5 has-[>[data-size=icon-xs]:last-child]:pr-2.5 has-[>button:last-child]:pr-1 has-[>kbd:last-child]:pr-1.5 has-[>svg:last-child]:pr-3',
          'group-data-[size=xs]/input-group:pr-2 group-data-[size=xs]/input-group:has-[>[data-size=icon-xs]:last-child]:pr-2 group-data-[size=xs]/input-group:has-[>svg:last-child]:pr-2.5',
          'group-data-[size=xl]/input-group:pr-3 group-data-[size=xl]/input-group:has-[>[data-size=icon-xs]:last-child]:pr-3 group-data-[size=xl]/input-group:has-[>svg:last-child]:pr-3.5',
          'group-data-[size=2xl]/input-group:pr-4 group-data-[size=2xl]/input-group:has-[>[data-size=icon-xs]:last-child]:pr-4 group-data-[size=2xl]/input-group:has-[>svg:last-child]:pr-4.5',
          'pl-1 has-[>button:first-child]:pl-2 has-[>kbd:first-child]:pl-2 has-[>svg:first-child]:pl-2.5',
          'group-data-[size=sm]/input-group:has-[>button:first-child]:pl-1.5 group-data-[size=sm]/input-group:has-[>kbd:first-child]:pl-1.5 group-data-[size=sm]/input-group:has-[>svg:first-child]:pl-2',
          'group-data-[size=xs]/input-group:has-[>button:first-child]:pl-1.5 group-data-[size=xs]/input-group:has-[>kbd:first-child]:pl-1.5 group-data-[size=xs]/input-group:has-[>svg:first-child]:pl-2',
          'group-data-[size=lg]/input-group:has-[>button:first-child]:pl-3 group-data-[size=lg]/input-group:has-[>kbd:first-child]:pl-3 group-data-[size=lg]/input-group:has-[>svg:first-child]:pl-3.5',
          'group-data-[size=xl]/input-group:has-[>button:first-child]:pl-3 group-data-[size=xl]/input-group:has-[>kbd:first-child]:pl-3 group-data-[size=xl]/input-group:has-[>svg:first-child]:pl-3.5',
          'group-data-[size=2xl]/input-group:has-[>button:first-child]:pl-3 group-data-[size=2xl]/input-group:has-[>kbd:first-child]:pl-3 group-data-[size=2xl]/input-group:has-[>svg:first-child]:pl-3.5',
        ),

        'inline-start': cn(
          'order-first pl-2.5 has-[>[data-size=icon-xs]:first-child]:pl-2.5 has-[>button:first-child]:pl-1 has-[>kbd:first-child]:pl-1.5 has-[>svg:first-child]:pl-3',
          'group-data-[size=xs]/input-group:pl-2 group-data-[size=xs]/input-group:has-[>[data-size=icon-xs]:first-child]:pl-2 group-data-[size=xs]/input-group:has-[>svg:first-child]:pl-2.5',
          'group-data-[size=xl]/input-group:pl-3 group-data-[size=xl]/input-group:has-[>[data-size=icon-xs]:first-child]:pl-3 group-data-[size=xl]/input-group:has-[>svg:first-child]:pl-3.5',
          'group-data-[size=2xl]/input-group:pl-4 group-data-[size=2xl]/input-group:has-[>[data-size=icon-xs]:first-child]:pl-4 group-data-[size=2xl]/input-group:has-[>svg:first-child]:pl-4.5',
          'pr-1 has-[>button:last-child]:pr-2 has-[>kbd:last-child]:pr-2 has-[>svg:last-child]:pr-2.5',
          'group-data-[size=sm]/input-group:has-[>button:last-child]:pr-1.5 group-data-[size=sm]/input-group:has-[>kbd:last-child]:pr-1.5 group-data-[size=sm]/input-group:has-[>svg:last-child]:pr-2',
          'group-data-[size=xs]/input-group:has-[>button:last-child]:pr-1.5 group-data-[size=xs]/input-group:has-[>kbd:last-child]:pr-1.5 group-data-[size=xs]/input-group:has-[>svg:last-child]:pr-2',
          'group-data-[size=lg]/input-group:has-[>button:last-child]:pr-3 group-data-[size=lg]/input-group:has-[>kbd:last-child]:pr-3 group-data-[size=lg]/input-group:has-[>svg:last-child]:pr-3.5',
          'group-data-[size=xl]/input-group:has-[>button:last-child]:pr-3 group-data-[size=xl]/input-group:has-[>kbd:last-child]:pr-3 group-data-[size=xl]/input-group:has-[>svg:last-child]:pr-3.5',
          'group-data-[size=2xl]/input-group:has-[>button:last-child]:pr-3 group-data-[size=2xl]/input-group:has-[>kbd:last-child]:pr-3 group-data-[size=2xl]/input-group:has-[>svg:last-child]:pr-3.5',
        ),
      },
    },
  },
);

export const inputGroupButtonVariants = cva(
  // A disabled control dims the whole group, so a disabled button inside it keeps its own opacity.
  'flex items-center gap-1 rounded-sm text-sm shadow-none group-has-[[data-slot=input-group-control]:disabled]/input-group:disabled:opacity-100',
  {
    defaultVariants: { size: 'default' },

    variants: {
      size: {
        default: cn(
          "h-6 px-1.5 [&>svg:not([class*='size-'])]:size-4",
          "group-data-[size=xs]/input-group:h-4 group-data-[size=xs]/input-group:px-1 group-data-[size=xs]/input-group:text-xs group-data-[size=xs]/input-group:[&>svg:not([class*='size-'])]:size-3",
          "group-data-[size=sm]/input-group:h-5 group-data-[size=sm]/input-group:text-xs group-data-[size=sm]/input-group:[&>svg:not([class*='size-'])]:size-3",
          'group-data-[size=lg]/input-group:h-7 group-data-[size=lg]/input-group:px-2',
          'group-data-[size=xl]/input-group:h-8 group-data-[size=xl]/input-group:gap-1.5 group-data-[size=xl]/input-group:px-2',
          'group-data-[size=2xl]/input-group:h-10 group-data-[size=2xl]/input-group:gap-2 group-data-[size=2xl]/input-group:px-2.5',
        ),

        icon: cn(
          'size-6 p-0 has-[>svg]:p-0',
          "group-data-[size=xs]/input-group:size-4 group-data-[size=xs]/input-group:[&>svg:not([class*='size-'])]:size-3",
          "group-data-[size=sm]/input-group:size-5 group-data-[size=sm]/input-group:[&>svg:not([class*='size-'])]:size-3",
          'group-data-[size=lg]/input-group:size-7',
          'group-data-[size=xl]/input-group:size-8',
          'group-data-[size=2xl]/input-group:size-10',
        ),

        'icon-sm': 'size-8 p-0 has-[>svg]:p-0',
        'icon-xs': cn(
          'size-5 p-0 has-[>svg]:p-0',
          'group-data-[size=xs]/input-group:size-4 group-data-[size=xs]/input-group:[&_svg]:size-3',
        ),
        sm: '',
        xs: "h-6 px-1.5 [&>svg:not([class*='size-'])]:size-3.5",
      },
    },
  },
);
