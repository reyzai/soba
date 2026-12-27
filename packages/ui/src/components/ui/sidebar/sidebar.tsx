import type { ComponentProps, CSSProperties, ReactElement } from 'react';

import { Sheet, SheetContent, SheetHeader, SheetTitle } from '#components/ui/sheet';
import { cn } from '#lib/utils';

import { useSidebar } from './sidebar-context';

const SIDEBAR_WIDTH_MOBILE = { '--sidebar-width': '18rem' } satisfies CSSProperties;

type SidebarProps = ComponentProps<'div'> & {
  readonly collapsible?: 'icon' | 'none' | 'offcanvas';
  readonly mobileLabel: string;
  readonly side?: 'left' | 'right';
  readonly variant?: 'floating' | 'inset' | 'sidebar';
};

export function Sidebar({
  children,
  className,
  collapsible = 'offcanvas',
  dir,
  mobileLabel,
  side = 'left',
  variant = 'sidebar',
  ...props
}: SidebarProps): ReactElement {
  const { isMobile, openMobile, setOpenMobile, state } = useSidebar();
  const padded = variant === 'floating' || variant === 'inset';

  if (collapsible === 'none') {
    return (
      <div
        data-slot="sidebar"
        {...props}
        className={cn(
          'flex h-full w-(--sidebar-width) flex-col bg-sidebar text-sidebar-foreground',
          className,
        )}
      >
        {children}
      </div>
    );
  }

  if (isMobile) {
    return (
      <Sheet onOpenChange={setOpenMobile} open={openMobile}>
        <SheetContent
          className="bg-sidebar p-0 text-sidebar-foreground data-[side=left]:w-(--sidebar-width) data-[side=right]:w-(--sidebar-width)"
          data-mobile="true"
          data-sidebar="sidebar"
          data-slot="sidebar"
          dir={dir}
          showCloseButton={false}
          side={side}
          style={SIDEBAR_WIDTH_MOBILE}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{mobileLabel}</SheetTitle>
          </SheetHeader>

          <div className="flex size-full flex-col">{children}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <div
      className="group peer hidden text-sidebar-foreground md:block"
      data-collapsible={state === 'collapsed' ? collapsible : ''}
      data-side={side}
      data-slot="sidebar"
      data-state={state}
      data-variant={variant}
    >
      {/* Holds the sidebar's width in the page flow, because the sidebar itself is fixed. */}
      <div
        className={cn(
          'relative w-(--sidebar-width) bg-transparent transition-width duration-sidebar ease-linear group-data-[collapsible=offcanvas]:w-0 group-data-[side=right]:rotate-180 motion-reduce:duration-0',
          {
            'group-data-[collapsible=icon]:w-(--sidebar-width-icon)': !padded,
            'group-data-[collapsible=icon]:w-(--sidebar-width-icon-inset)': padded,
          },
        )}
        data-slot="sidebar-gap"
      />

      <div
        data-side={side}
        data-slot="sidebar-container"
        {...props}
        className={cn(
          'fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) transition-inset-width duration-sidebar ease-linear motion-reduce:duration-0 md:flex',
          'data-[side=left]:left-0 group-data-[collapsible=offcanvas]:data-[side=left]:-left-(--sidebar-width)',
          'data-[side=right]:right-0 group-data-[collapsible=offcanvas]:data-[side=right]:-right-(--sidebar-width)',
          {
            'group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=right]:border-l':
              !padded,
            'p-2 group-data-[collapsible=icon]:w-(--sidebar-width-icon-inset-ring)': padded,
          },
          className,
        )}
      >
        <div
          className="flex size-full flex-col bg-sidebar group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:shadow-sm group-data-[variant=floating]:ring-1 group-data-[variant=floating]:ring-sidebar-border"
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

// The area beside the sidebar. It holds the header too, so the page inside brings its own `main`.
export function SidebarInset({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="sidebar-inset"
      {...props}
      className={cn(
        'relative flex w-full flex-1 flex-col bg-background',
        'md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2',
        className,
      )}
    />
  );
}

export function SidebarHeader({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-sidebar="header"
      data-slot="sidebar-header"
      {...props}
      className={cn('flex flex-col gap-2 px-2 pt-2 pb-1', className)}
    />
  );
}

export function SidebarFooter({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-sidebar="footer"
      data-slot="sidebar-footer"
      {...props}
      className={cn('flex flex-col gap-2 p-2', className)}
    />
  );
}

export function SidebarContent({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-sidebar="content"
      data-slot="sidebar-content"
      {...props}
      className={cn(
        'no-scrollbar flex min-h-0 flex-1 flex-col gap-1 overflow-auto group-data-[collapsible=icon]:overflow-hidden',
        className,
      )}
    />
  );
}
