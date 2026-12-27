import type { Dimensions, Rect } from '@xyflow/react';

import type { Canvas, CanvasCard } from './canvas.ts';
import type { ScreenSize } from './screen-size.ts';

import { placeFlow } from './place-flow.ts';
import { placeInRow, placeStates } from './place-states.ts';
import { LONG_PAGE_HEIGHT } from './screen-size.ts';

export interface CardPlaces {
  // By the name of the card.
  readonly cards: ReadonlyMap<string, Rect>;
  // By the ID of the state, also of a state that no story has. Empty on a canvas that shows no flow.
  readonly flow: ReadonlyMap<string, Rect>;
}

type ReadPageSize = (card: CanvasCard) => Dimensions;

function placeGrid(
  { cards, sideBySide }: Canvas,
  { height, isFullHeight, width }: ScreenSize,
  readPageSize: ReadPageSize,
): readonly Rect[] {
  const pages = cards.map((card) => readPageSize(card));

  return sideBySide === null
    ? placeStates(pages, { height: isFullHeight ? LONG_PAGE_HEIGHT : height, width })
    : placeInRow(pages);
}

// The place of each card on its canvas: in the order of a flow, side by side, or in a grid.
export function placeCards(
  canvas: Canvas,
  screen: ScreenSize,
  readPageSize: ReadPageSize,
): CardPlaces {
  const { cards, steps } = canvas;
  const pages = new Map(cards.map((card) => [card.id, readPageSize(card)]));
  const flow = placeFlow(steps, screen, pages);
  const grid = steps.length === 0 ? placeGrid(canvas, screen, readPageSize) : [];

  return {
    cards: new Map(
      cards.flatMap(({ id, name }, index) => {
        const rect = flow.get(id) ?? grid[index];

        return rect === undefined ? [] : [[name, rect]];
      }),
    ),
    flow,
  };
}
