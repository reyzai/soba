import { useEffect, useEffectEvent } from 'react';

import type { ParticipantPlace } from './participant-place.ts';

import { findLeader } from './room-state.ts';
import { room } from './room.ts';

// Runs with each new place of the followed person. The place changes many times a second, so it
// renders nothing by itself.
export function useLeaderPlace(onPlace: (place: ParticipantPlace) => void, isReady = true): void {
  const showPlace = useEffectEvent(onPlace);

  useEffect(() => {
    let shown: ParticipantPlace | null = null;

    function readLeaderPlace(): void {
      const place = findLeader(room.state)?.place ?? null;

      if (place !== shown) {
        shown = place;

        if (place !== null) {
          showPlace(place);
        }
      }
    }

    if (!isReady) {
      return undefined;
    }

    readLeaderPlace();

    return room.subscribe(readLeaderPlace);
  }, [isReady]);
}
