import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';

import { showServerMenu } from './server-menu.ts';

// The last row of the menu of the projects. The Mac app draws the menu that it opens.
export function ServersButton(): JSX.Element {
  return (
    <button
      aria-haspopup="menu"
      className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-paragraph-0-8125rem outline-none select-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring"
      onClick={({ currentTarget }) => {
        showServerMenu(currentTarget, 'beside');
      }}
      type="button"
    >
      {/* The name starts under the names of the projects. */}
      <span className="flex w-6 justify-center text-muted-foreground">
        <BoardIcon className="size-4" symbol="server.rack" />
      </span>

      <span className="flex-1 text-left">Servers</span>
      <BoardIcon className="size-4 text-muted-foreground" symbol="chevron.right" />
    </button>
  );
}
