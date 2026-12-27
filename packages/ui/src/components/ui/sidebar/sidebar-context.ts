import { createContext, useContext } from 'react';

declare module 'react' {
  interface CSSProperties {
    '--sidebar-width'?: string;
    '--sidebar-width-icon'?: string;
    '--sidebar-width-icon-inset'?: string;
    '--sidebar-width-icon-inset-ring'?: string;
  }
}

export interface SidebarContextValue {
  readonly isMobile: boolean;
  readonly open: boolean;
  readonly openMobile: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly setOpenMobile: (open: boolean) => void;
  readonly state: 'collapsed' | 'expanded';
  readonly switchSidebar: () => void;
}

export const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext);

  if (context === null) {
    throw new Error('useSidebar must be used within a SidebarProvider.');
  }

  return context;
}
