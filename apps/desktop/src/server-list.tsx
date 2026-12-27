import type { JSX } from 'react';

import { startTransition } from 'react';

import type { ServerMenuItem } from './server-menu.tsx';
import type { Server } from './shell.gen.ts';

import { ServerItem } from './server-item.tsx';
import { copyInvitationLink } from './shell.ts';
import { useRowDrag } from './use-row-drag.ts';
import { useServerStatuses } from './use-server-statuses.ts';

interface ServerListProps {
  readonly onAdd: () => void;
  readonly onMove: (server: Server, place: number) => void;
  readonly onOpen: (server: Server) => void;
  readonly onRemove: (server: Server) => void;
  readonly onRename: (server: Server) => void;
  readonly rowHeight: number;
  readonly servers: readonly Server[];
}

export function ServerList({
  onAdd,
  onMove,
  onOpen,
  onRemove,
  onRename,
  rowHeight,
  servers,
}: ServerListProps): JSX.Element {
  const statuses = useServerStatuses(servers);
  const { acceptDrop, handleDragEnd, handleDrop, ordered, watchRow } = useRowDrag(servers, onMove);

  function listItems(server: Server, place: number): readonly ServerMenuItem[] {
    // The board of this Mac belongs to the app, so the person cannot remove it.
    const isThisMac = server.startCommand !== null;

    function bindMove(newPlace: number): () => void {
      return () => {
        onMove(server, newPlace);
      };
    }

    function bind(action: (server: Server) => void): () => void {
      return () => {
        action(server);
      };
    }

    return [
      { label: 'Open', onPress: bind(onOpen) },
      ...(isThisMac
        ? []
        : [
            { label: 'Rename…', onPress: bind(onRename) },
            {
              label: 'Copy Invitation Link',
              onPress: bind((invited) => {
                startTransition(async () => copyInvitationLink(invited));
              }),
            },
          ]),
      ...(place === 0 ? [] : [{ label: 'Move Up', onPress: bindMove(place - 1) }]),
      ...(place === servers.length - 1
        ? []
        : [{ label: 'Move Down', onPress: bindMove(place + 1) }]),
      ...(isThisMac ? [] : [{ label: 'Remove…', onPress: bind(onRemove) }]),
    ];
  }

  return (
    <div
      className="flex min-h-0 w-full flex-col divide-y divide-divider overflow-clip rounded-2xl bg-raised shadow-raised"
      onDragEnd={handleDragEnd}
      onDragEnter={acceptDrop}
      onDragOver={acceptDrop}
      onDrop={handleDrop}
    >
      {/* A drag to the edge brings the next row into view, because of the space around the row that it is on. */}
      <ul
        className="divide-y divide-divider overflow-y-auto overscroll-contain motion-safe:scroll-smooth"
        style={{ scrollPaddingBlock: rowHeight }}
      >
        {ordered.map((server, place) => (
          <ServerItem
            key={server.address}
            drag={watchRow(server, place)}
            height={rowHeight}
            menuItems={listItems(server, place)}
            server={server}
            status={statuses[server.address]}
            onOpen={() => {
              onOpen(server);
            }}
          />
        ))}
      </ul>

      <button
        className="flex h-11 shrink-0 items-center gap-2.5 px-4 text-left text-sm font-medium -outline-offset-2 outline-accent-ring hover:bg-hover focus-visible:outline-2"
        type="button"
        onClick={onAdd}
      >
        <span aria-hidden className="size-4 bg-text-quiet mask-plus" />
        Add Server…
      </button>
    </div>
  );
}
