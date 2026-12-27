import type { JSX } from 'react';

import { useState } from 'react';

import type { ServerMenuItem } from './server-menu.tsx';
import type { Server, ServerStatus } from './shell.gen.ts';
import type { RowDragHandlers } from './use-row-drag.ts';

import { ServerMenu } from './server-menu.tsx';
import { ServerRow } from './server-row.tsx';

interface ServerItemProps {
  readonly drag: RowDragHandlers;
  // The app makes room for as many rows of this height in the window.
  readonly height: number;
  readonly menuItems: readonly ServerMenuItem[];
  readonly onOpen: () => void;
  readonly server: Server;
  readonly status: ServerStatus | undefined;
}

/** A row of the list with its menu. A right click opens the menu too, and a drag moves the row. */
export function ServerItem({
  drag,
  height,
  menuItems,
  onOpen,
  server,
  status,
}: ServerItemProps): JSX.Element {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <li className="flex items-center gap-1.5 hover:bg-hover" style={{ height }}>
      <ServerRow
        drag={drag}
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
    </li>
  );
}
