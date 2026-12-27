import type { DragEvent } from 'react';

import { useState } from 'react';

import type { Server } from './shell.gen.ts';

import { moveInList } from './use-servers.ts';

interface Drag {
  readonly place: number;
  readonly server: Server;
}

export interface RowDragHandlers {
  readonly handleDragEnd: () => void;
  readonly handleDragEnter: () => void;
  readonly handleDragOver: (event: DragEvent) => void;
  readonly handleDragStart: (event: DragEvent) => void;
  readonly handleDrop: () => void;
}

interface RowDrag {
  /** The servers in the order that a drop would give them. */
  readonly ordered: readonly Server[];
  readonly watchRow: (server: Server, place: number) => RowDragHandlers;
}

// Moves a row to the place of each row that the pointer comes to. The list keeps the order at the drop.
export function useRowDrag(
  servers: readonly Server[],
  onMove: (server: Server, place: number) => void,
): RowDrag {
  const [drag, setDrag] = useState<Drag | null>(null);

  const ordered = drag === null ? servers : moveInList(servers, drag.server, drag.place);

  return {
    ordered,
    watchRow: (server, place) => ({
      handleDragEnd: () => {
        setDrag(null);
      },
      handleDragEnter: () => {
        if (drag !== null) {
          setDrag({ ...drag, place });
        }
      },
      handleDragOver: (event) => {
        if (drag !== null) {
          event.preventDefault();
        }
      },
      handleDragStart: (event) => {
        event.dataTransfer.effectAllowed = 'move';
        setDrag({ place, server });
      },
      handleDrop: () => {
        if (drag !== null) {
          setDrag(null);
          onMove(drag.server, drag.place);
        }
      },
    }),
  };
}
