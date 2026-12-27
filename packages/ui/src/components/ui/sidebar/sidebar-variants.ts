import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const sidebarMenuButtonVariants = cva(
  cn(
    'peer/menu-button group/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm ring-sidebar-ring outline-hidden transition-size-padding',
    'group-has-data-[sidebar=menu-action]/menu-item:pr-8 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! focus-visible:ring-2',
    'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent active:text-sidebar-accent-foreground',
    'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
    'data-open:hover:bg-sidebar-accent data-open:hover:text-sidebar-accent-foreground data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground',
    '[&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate',
  ),
  {
    defaultVariants: { size: 'default' },

    variants: {
      size: {
        default: 'h-8',
        sm: 'h-7',
        lg: 'h-12 group-data-[collapsible=icon]:p-0!',
      },
    },
  },
);
