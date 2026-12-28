import type { JSX } from 'react';

import { SidebarMenuButton, SidebarMenuItem } from '@soba/ui/components/ui/sidebar';

import type { PublishedBoard } from '#server/published-board.ts';

import { toBoardLabel, visitBoard } from './boards.ts';
import { SidebarIcon } from './sidebar-icon.tsx';
import { sidebarRowVariants } from './sidebar-row-variants.ts';

interface BackToFirstBoardProps {
  readonly board: PublishedBoard;
}

// The way out of a branch, to the same page of the default branch.
export function BackToFirstBoard({ board }: BackToFirstBoardProps): JSX.Element {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={sidebarRowVariants()}
        onClick={() => {
          visitBoard(board.name);
        }}
      >
        <SidebarIcon symbol="chevron.left" />
        <span className="flex-1 truncate">Back to {toBoardLabel(board)}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
