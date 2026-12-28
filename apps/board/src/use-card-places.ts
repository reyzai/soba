import type { Canvas } from './canvas.ts';
import type { CardPlaces } from './place-cards.ts';
import type { PageSizes } from './use-page-sizes.ts';
import type { View } from './view.ts';

import { findPickedCard } from './canvas.ts';
import { placeCards } from './place-cards.ts';
import { findLeader } from './room-state.ts';
import { useRoom } from './room.ts';
import { useCameraAnchor } from './use-camera-anchor.ts';
import { usePageSizes } from './use-page-sizes.ts';

// The place of each card. The cards move when a page tells its full height, and the picked one stays where the
// person sees it. In a follow, the card in the middle of the followed person's window stays.
export function useCardPlaces(canvas: Canvas, view: View): CardPlaces & PageSizes {
  const { readPageSize } = usePageSizes(canvas, view.locale);
  const places = placeCards(canvas, view.viewport, readPageSize);
  const isFollowing = useRoom((room) => findLeader(room) !== undefined);
  const leaderCard = useRoom((room) => findLeader(room)?.place?.middleCard?.name);
  const anchorCard = isFollowing ? leaderCard : findPickedCard(canvas)?.name;

  useCameraAnchor({
    name: anchorCard,
    preset: view.viewport.preset.value,
    rect: anchorCard === undefined ? undefined : places.cards.get(anchorCard),
  });

  return { ...places, readPageSize };
}
