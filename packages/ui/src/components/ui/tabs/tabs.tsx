import type { VariantProps } from 'class-variance-authority';
import type { ReactElement } from 'react';

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

const tabsListVariants = cva(
  'group/tabs-list inline-flex w-fit items-center text-muted-foreground',
  {
    // A compound class comes after each variant class, so the small padding wins.
    compoundVariants: [{ class: 'p-0.5', size: 'sm', variant: 'default' }],
    defaultVariants: { size: 'default', variant: 'default' },

    variants: {
      size: {
        default: '',
        sm: '',
      },

      variant: {
        // Tabs wider than the row scroll inside the track. Base UI brings the active one into view.
        default:
          'no-scrollbar max-w-full overflow-x-auto overflow-y-hidden rounded-lg bg-muted p-0.75',
        // The bottom padding holds the line under the active tab, so the list stands 36 px high.
        line: 'gap-1 px-0.75 pb-1.5',
      },
    },
  },
);

export function Tabs({ className, ...props }: TabsPrimitive.Root.Props): ReactElement {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      {...props}
      className={cn('group/tabs flex min-w-0 flex-col gap-2', className)}
    />
  );
}

export function TabsList({
  className,
  size = 'default',
  variant = 'default',
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>): ReactElement {
  return (
    <TabsPrimitive.List
      data-size={size}
      data-slot="tabs-list"
      data-variant={variant}
      {...props}
      className={cn(tabsListVariants({ size, variant }), className)}
    />
  );
}

export function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props): ReactElement {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      {...props}
      className={cn(
        'relative inline-flex min-h-7.25 items-center justify-center gap-1.5 rounded-lg border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground',
        'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
        'data-active:bg-background data-active:text-foreground data-active:shadow-sm dark:data-active:border-input dark:data-active:bg-input/30 dark:data-active:text-foreground',
        // A small tab is 20 px high, so its list stands 24 px high.
        'group-data-[size=sm]/tabs-list:min-h-5 group-data-[size=sm]/tabs-list:gap-1 group-data-[size=sm]/tabs-list:rounded-md group-data-[size=sm]/tabs-list:px-1.5 group-data-[size=sm]/tabs-list:py-px group-data-[size=sm]/tabs-list:text-xs',
        'group-data-[variant=line]/tabs-list:data-active:bg-transparent group-data-[variant=line]/tabs-list:data-active:shadow-none dark:group-data-[variant=line]/tabs-list:data-active:border-transparent dark:group-data-[variant=line]/tabs-list:data-active:bg-transparent',
        // 7 px below the padding box: the tab's 1 px border, then the list's 6 px bottom padding.
        'after:absolute after:inset-x-0 after:-bottom-1.75 after:h-0.5 after:bg-foreground after:opacity-0 after:transition-opacity group-data-[variant=line]/tabs-list:data-active:after:opacity-100',
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
    />
  );
}

export function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props): ReactElement {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      {...props}
      className={cn('flex-1 text-sm outline-none', className)}
    />
  );
}
