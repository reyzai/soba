import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';

interface SidebarIconProps {
  readonly fallback?: string | undefined;
  readonly symbol: string;
}

// Each icon of the sidebar takes the same place, so the names of all rows start on one line.
export function SidebarIcon({ fallback, symbol }: SidebarIconProps): JSX.Element {
  return (
    <span className="flex w-4.5 shrink-0 justify-center text-sidebar-icon">
      <BoardIcon fallback={fallback} symbol={symbol} />
    </span>
  );
}
