import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { useSidebar } from '@soba/ui/components/ui/sidebar';

import { capsuleVariants } from './capsule-variants.ts';

export function SidebarToggle(): JSX.Element {
  const { switchSidebar } = useSidebar();

  return (
    <Button
      aria-label="Show or hide the sidebar"
      className={capsuleVariants()}
      onClick={switchSidebar}
      size="icon-sm"
      variant="ghost"
    >
      <BoardIcon symbol="sidebar.left" />
    </Button>
  );
}
