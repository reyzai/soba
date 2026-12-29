import type { JSX, ReactNode } from 'react';

import { TabsContent } from '@soba/ui/components/ui/tabs';

export type SidebarList = 'flows' | 'inbox' | 'screens';

interface SidebarListPanelProps {
  readonly children: ReactNode;
  readonly value: SidebarList;
}

// One list of the sidebar, as wide as the sidebar, with a scroll of its own. It stays on the page out of view,
// because a swipe shows two lists at once. Its tab makes it inert there, so it takes no focus.
export function SidebarListPanel({ children, value }: SidebarListPanelProps): JSX.Element {
  return (
    <TabsContent
      className="no-scrollbar flex min-h-0 w-full shrink-0 grow-0 basis-full snap-start snap-always flex-col overflow-x-hidden overflow-y-auto px-2.5 pb-3"
      data-list={value}
      data-slot="sidebar-content"
      hidden={false}
      keepMounted
      tabIndex={-1}
      value={value}
    >
      {children}
    </TabsContent>
  );
}
