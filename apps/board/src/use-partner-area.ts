import type { Rect } from '@xyflow/react';

import { useReactFlow } from '@xyflow/react';

import type { ParticipantPlace } from './participant-place.ts';

// The part of this canvas that shows what a partner sees on theirs. The two can have the same card at two places,
// because the pages above it told their height to only one of them.
export function usePartnerArea(): (place: ParticipantPlace) => Rect {
  const { getNode } = useReactFlow();

  return ({ area, middleCard }) => {
    const here = middleCard === null ? undefined : getNode(middleCard.name)?.position;

    return middleCard === null || here === undefined
      ? area
      : { ...area, x: area.x + here.x - middleCard.x, y: area.y + here.y - middleCard.y };
  };
}
