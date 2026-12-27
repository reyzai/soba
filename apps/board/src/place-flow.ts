import type { Dimensions, Rect } from '@xyflow/react';

import type { FlowStep } from './flow.ts';

import { placeRows, toCardSize } from './place-states.ts';

// Room for a step and its action between two columns.
export const FLOW_COLUMN_GAP = 640;

// Room for the names of the cards and, over them, for a step that goes over a column.
export const FLOW_ROW_GAP = 480;

interface Spot {
  readonly column: number;
  readonly row: number;
}

// A state stands one column after the state that first leads to it, in the first free row from there
// down. So the first way through the flow goes straight to the right, and each branch goes below it.
export function placeFlow(
  steps: readonly FlowStep[],
  usualPage: Dimensions,
  // The pages with a size of their own, by the ID of their state.
  pages: ReadonlyMap<string, Dimensions> = new Map(),
): ReadonlyMap<string, Rect> {
  const spots = new Map<string, Spot>();
  const nextRows = new Map<number, number>();

  function addSpot(state: string, column: number, firstRow: number): Spot {
    const spot = { column, row: Math.max(firstRow, nextRows.get(column) ?? 0) };

    nextRows.set(column, spot.row + 1);
    spots.set(state, spot);

    return spot;
  }

  for (const { from, to } of steps) {
    const { column, row } = spots.get(from) ?? addSpot(from, 0, 0);

    if (!spots.has(to)) {
      addSpot(to, column + 1, row);
    }
  }

  function findPage(state: string): Dimensions {
    return pages.get(state) ?? usualPage;
  }

  const rows = Map.groupBy(spots.keys(), (state) => spots.get(state)?.row ?? 0);
  // Each row up to the last one has a state.
  const orderedRows = [...rows].toSorted(([one], [other]) => one - other);

  const tops = placeRows(
    orderedRows.map(([, states]) => states.map((state) => findPage(state))),
    FLOW_ROW_GAP,
  );

  return new Map(
    [...spots].map(([state, { column, row }]) => {
      const { height, width } = toCardSize(findPage(state));

      return [state, { height, width, x: column * (width + FLOW_COLUMN_GAP), y: tops[row] ?? 0 }];
    }),
  );
}
