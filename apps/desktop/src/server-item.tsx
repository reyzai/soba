import type { JSX } from 'react';

import { useState } from 'react';

import type { ServerMenuItem } from './server-menu.tsx';
import type { Server, ServerStatus } from './shell.gen.ts';
import type { RowState, WatchedRow } from './use-row-drag.ts';

import { ServerMenu } from './server-menu.tsx';
import { ServerRow } from './server-row.tsx';

const STATE_CLASS_NAMES = {
  idle: 'hover:bg-hover',
  // The page is see-through, so the picture of a row needs a fill. Without it, its text stands over the list.
  lifted: 'rounded-xl bg-menu inset-ring inset-ring-divider',
  moving: 'opacity-0',
  waiting: '',
} as const satisfies Record<RowState, string>;

interface ServerItemProps {
  readonly drag: WatchedRow;
  // The app makes room for as many rows of this height in the window.
  readonly height: number;
  readonly menuItems: readonly ServerMenuItem[];
  readonly onOpen: () => void;
  readonly server: Server;
  readonly status: ServerStatus | undefined;
}

/** A row of the list with its menu. A right click opens the menu too, and a drag moves the row. */
export function ServerItem({
  drag: { handleDragEnter, handleDragStart, state },
  height,
  menuItems,
  onOpen,
  server,
  status,
}: ServerItemProps): JSX.Element {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <li style={{ height }}>
      <div
        className={`flex h-full items-center gap-1.5 ${STATE_CLASS_NAMES[state]}`}
        // A press on the button of the menu opens it at once, so the same press moves no row.
        draggable={!isMenuOpen}
        onDragEnter={handleDragEnter}
        onDragStart={handleDragStart}
      >
        <ServerRow
          server={server}
          status={status}
          onPick={onOpen}
          onShowMenu={() => {
            setIsMenuOpen(true);
          }}
        />

        <ServerMenu
          isOpen={isMenuOpen}
          items={menuItems}
          name={server.name}
          onOpenChange={setIsMenuOpen}
        />
      </div>
    </li>
  );
}
