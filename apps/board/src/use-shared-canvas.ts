import { useEffect, useEffectEvent } from 'react';

import type { Canvas } from './canvas.ts';
import type { CanvasMode } from './use-canvas-mode.ts';
import type { FullView } from './use-full-view.ts';
import type { Slides } from './use-slides.ts';
import type { View } from './view.ts';

import { toCanvasName } from './place.ts';
import { findLeader } from './room-state.ts';
import { useRoom } from './room.ts';
import { useLeaderPlace } from './use-leader-place.ts';
import { usePartnerArea } from './use-partner-area.ts';
import { useSendCursor } from './use-send-cursor.ts';
import { useSendPlace } from './use-send-place.ts';
import { useShowArea } from './use-show-area.ts';

interface SharedCanvas {
  readonly canvas: Canvas;
  readonly changeMode: (mode: CanvasMode) => void;
  readonly fullView: FullView;
  readonly hasOpened: boolean;
  readonly mode: CanvasMode;
  readonly slides: Slides;
  readonly view: View;
}

// Shows this canvas to the others, and shows here what the followed person sees on the same canvas.
export function useSharedCanvas(shared: SharedCanvas): void {
  const { canvas, changeMode, fullView, hasOpened, mode, slides, view } = shared;
  const { addressFlow: flow, name: canvasName, pickedState: state, screen, sideBySide } = canvas;
  const { fullViewCard } = fullView;
  const viewport = view.viewport.name;
  const showArea = useShowArea();
  const toOwnArea = usePartnerArea();

  const isLeaderHere = useRoom((room) => {
    const place = findLeader(room)?.place;

    return place ? toCanvasName(place) === canvasName : false;
  });

  // The version with a new state can come here later than to the followed person.
  const leaderCard = useRoom((room) => {
    const name = findLeader(room)?.place?.fullViewCard ?? null;

    return canvas.cards.some((card) => card.name === name) ? name : null;
  });

  useSendPlace({ flow, sideBySide, fullViewCard, mode, screen, state, view });
  useSendCursor({ canvas: canvasName, fullViewCard, viewport });

  useLeaderPlace((place) => {
    if (toCanvasName(place) === canvasName && place.view.viewport.name === viewport) {
      changeMode(place.mode);
      showArea(toOwnArea(place));
    }
  }, hasOpened);

  const showLeaderCard = useEffectEvent((name: string | null) => {
    if (name === null) {
      fullView.exitFullView();
    } else {
      slides.showCard(name);
    }
  });

  useEffect(() => {
    if (isLeaderHere) {
      showLeaderCard(leaderCard);
    }
  }, [isLeaderHere, leaderCard]);
}
