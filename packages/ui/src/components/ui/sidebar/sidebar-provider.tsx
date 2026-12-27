import type { ComponentProps, CSSProperties, ReactElement } from 'react';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useIsMobile } from '#hooks/use-mobile';
import { cn } from '#lib/utils';

import type { SidebarContextValue } from './sidebar-context';

import { SidebarContext } from './sidebar-context';

const SIDEBAR_KEYBOARD_SHORTCUT = 'b';

// The floating and inset variants pad the icon strip by --spacing(4) and draw a 1px ring on each side.
const SIDEBAR_WIDTHS = {
  '--sidebar-width': '13rem',
  '--sidebar-width-icon': '3rem',
  '--sidebar-width-icon-inset': 'calc(var(--sidebar-width-icon) + 1rem)',
  '--sidebar-width-icon-inset-ring': 'calc(var(--sidebar-width-icon) + 1rem + 2px)',
} satisfies CSSProperties;

type SidebarProviderProps = ComponentProps<'div'> & {
  readonly defaultOpen?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly open?: boolean;
};

export function SidebarProvider({
  children,
  className,
  defaultOpen = true,
  onOpenChange,
  open: openProp,
  style,
  ...props
}: SidebarProviderProps): ReactElement {
  const isMobile = useIsMobile();
  const [openMobile, setOpenMobile] = useState(false);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = openProp ?? uncontrolledOpen;

  const setOpen = useCallback(
    (value: boolean) => {
      if (onOpenChange === undefined) {
        setUncontrolledOpen(value);
      } else {
        onOpenChange(value);
      }
    },
    [onOpenChange],
  );

  const switchSidebar = useCallback(() => {
    if (isMobile) {
      setOpenMobile((current) => !current);
    } else {
      setOpen(!open);
    }
  }, [isMobile, open, setOpen]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === SIDEBAR_KEYBOARD_SHORTCUT && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        switchSidebar();
      }
    }

    globalThis.addEventListener('keydown', handleKeyDown);

    return (): void => {
      globalThis.removeEventListener('keydown', handleKeyDown);
    };
  }, [switchSidebar]);

  const context = useMemo<SidebarContextValue>(
    () => ({
      isMobile,
      open,
      openMobile,
      setOpen,
      setOpenMobile,
      state: open ? 'expanded' : 'collapsed',
      switchSidebar,
    }),
    [isMobile, open, openMobile, setOpen, switchSidebar],
  );

  return (
    <SidebarContext value={context}>
      <div
        data-slot="sidebar-wrapper"
        {...props}
        className={cn(
          'group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar',
          className,
        )}
        style={{ ...SIDEBAR_WIDTHS, ...style }}
      >
        {children}
      </div>
    </SidebarContext>
  );
}
