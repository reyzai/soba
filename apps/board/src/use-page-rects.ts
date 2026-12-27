import type { Rect } from '@xyflow/react';

import { useReactFlow } from '@xyflow/react';

import { toPageRect } from './place-states.ts';

// Finds the page of a card on the canvas.
export function usePageRects(): (card: string) => Rect | undefined {
  const { getNode } = useReactFlow();

  return (card) => {
    const { height = 0, position, width = 0 } = getNode(card) ?? {};

    return position && toPageRect({ ...position, height, width });
  };
}
