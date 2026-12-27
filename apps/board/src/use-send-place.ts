import type { Rect } from '@xyflow/react';

import { Throttle } from '@soba/bridge';
import { useStoreApi } from '@xyflow/react';
import { useEffect, useEffectEvent } from 'react';

import type { ParticipantPlace } from './participant-place.ts';

import { STEP_MS } from './flight-time.ts';
import { findLeaderId } from './room-state.ts';
import { room, useRoom } from './room.ts';
import { useMiddleCard } from './use-middle-card.ts';

type ShownPlace = Omit<ParticipantPlace, 'area' | 'leaderId' | 'middleCard'>;

// Tells the others what this window shows, on each change of it.
export function useSendPlace(place: ShownPlace): void {
  const { flow, sideBySide, fullViewCard, mode, screen, state, view } = place;
  const store = useStoreApi();
  const leaderId = useRoom(findLeaderId);
  const { locale, theme } = view;
  const { isFullHeight, name: viewport } = view.viewport;
  const findMiddleCard = useMiddleCard();

  const readMiddleCard = useEffectEvent((area: Rect) =>
    isFullHeight ? findMiddleCard(area) : null,
  );

  useEffect(() => {
    const places = new Throttle(STEP_MS, () => {
      const { domNode, height, transform, width } = store.getState();
      const [left, top, zoom] = transform;
      // The window cuts off a part of the canvas then, so the others would get another zoom.
      const isSidebarMoving = domNode?.closest('[data-sidebar-motion]');

      if (height > 0 && width > 0 && !isSidebarMoving) {
        const area = {
          height: height / zoom,
          width: width / zoom,
          x: -left / zoom,
          y: -top / zoom,
        };

        room.sendPlace({
          area: flow === null ? area : { flow: area },
          flow,
          sideBySide,
          fullScreenCard: fullViewCard,
          leaderId,
          middleCard: readMiddleCard(area),
          mode,
          screen,
          state,
          view: { locale, theme, viewport },
        });
      }
    });

    places.send(undefined);

    const stop = store.subscribe(() => {
      places.send(undefined);
    });

    return (): void => {
      stop();
      places.cancel();
    };
  }, [
    flow,
    sideBySide,
    fullViewCard,
    leaderId,
    locale,
    mode,
    screen,
    state,
    store,
    theme,
    viewport,
  ]);
}
