import type { Rect, XYPosition } from '@xyflow/react';

import { useReactFlow } from '@xyflow/react';

import type { ParticipantPlace } from './participant-place.ts';

function toMiddle({ height, width, x, y }: Rect): XYPosition {
  return { x: x + width / 2, y: y + height / 2 };
}

// Finds the card nearest to the middle of a part of the canvas, and its place there.
export function useMiddleCard(): (area: Rect) => ParticipantPlace['middleCard'] {
  const { getNodes } = useReactFlow();

  function findMiddleCard(area: Rect): ParticipantPlace['middleCard'] {
    const middle = toMiddle(area);

    const [nearest] = getNodes()
      .map(({ height = 0, id: name, position: { x, y }, width = 0 }) => {
        const card = toMiddle({ height, width, x, y });

        return { distance: Math.hypot(card.x - middle.x, card.y - middle.y), name, x, y };
      })
      .toSorted((one, other) => one.distance - other.distance);

    return nearest === undefined ? null : { name: nearest.name, x: nearest.x, y: nearest.y };
  }

  return findMiddleCard;
}
