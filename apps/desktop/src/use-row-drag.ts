import type { DragEvent } from 'react';

import { useState } from 'react';

import type { Server } from './shell.gen.ts';

import { moveInList } from './use-servers.ts';

interface Drag {
  /** WebKit takes the picture of the row after `dragstart`, so the row stays in sight until the first `dragenter`. */
  readonly isUnderWay: boolean;
  readonly place: number;
  readonly server: Server;
}

// `lifted` is how the row looks in the picture under the pointer, and `moving` is the place that it left.
export type RowState = 'idle' | 'lifted' | 'moving' | 'waiting';

export interface WatchedRow {
  readonly handleDragEnter: (event: DragEvent) => void;
  readonly handleDragStart: (event: DragEvent) => void;
  readonly state: RowState;
}

interface RowDrag {
  /** The list takes the drop, so a drop between two rows or on a button of a row counts too. */
  readonly acceptDrop: (event: DragEvent) => void;
  readonly handleDragEnd: () => void;
  readonly handleDrop: () => void;
  /** The servers in the order that a drop would give them. */
  readonly ordered: readonly Server[];
  readonly watchRow: (server: Server, place: number) => WatchedRow;
}

function findRowState(drag: Drag | null, server: Server): RowState {
  if (drag === null) {
    return 'idle';
  }

  if (drag.server.address !== server.address) {
    return 'waiting';
  }

  return drag.isUnderWay ? 'moving' : 'lifted';
}

// Moves a row to the place of each row that the pointer comes to. The list keeps the order at the drop.
export function useRowDrag(
  servers: readonly Server[],
  onMove: (server: Server, place: number) => void,
): RowDrag {
  const [drag, setDrag] = useState<Drag | null>(null);

  return {
    acceptDrop: (event) => {
      if (drag !== null) {
        event.preventDefault();
      }
    },
    handleDragEnd: () => {
      setDrag(null);
    },
    handleDrop: () => {
      if (drag !== null) {
        setDrag(null);
        onMove(drag.server, drag.place);
      }
    },
    ordered: drag === null ? servers : moveInList(servers, drag.server, drag.place),
    watchRow: (server, place) => ({
      handleDragEnter: ({ currentTarget }) => {
        if (drag !== null) {
          setDrag({ ...drag, isUnderWay: true, place });
          // WebKit scrolls no list during a drag.
          currentTarget.scrollIntoView({ block: 'nearest' });
        }
      },
      handleDragStart: ({ dataTransfer }) => {
        dataTransfer.effectAllowed = 'move';
        setDrag({ isUnderWay: false, place, server });
      },
      state: findRowState(drag, server),
    }),
  };
}
