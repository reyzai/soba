import type { Rect } from '@xyflow/react';

import { useReactFlow, useStoreApi } from '@xyflow/react';
import { startTransition, useEffect, useRef } from 'react';

interface AnchorCard {
  readonly name: string | undefined;
  // The camera shows the card again after a switch to another preset, so that move is no shift.
  readonly preset: string;
  readonly rect: Rect | undefined;
}

interface ShownCard {
  readonly name: string;
  readonly preset: string;
  readonly x: number;
  readonly y: number;
}

// Keeps a card at its place in the window when the cards around it change their sizes, as the scroll
// anchoring of a browser does.
export function useCameraAnchor({ name, preset, rect }: AnchorCard): void {
  const { setViewport } = useReactFlow();
  const store = useStoreApi();
  const shown = useRef<ShownCard>(null);
  const { x, y } = rect ?? {};

  useEffect(() => {
    const before = shown.current;

    if (name === undefined || x === undefined || y === undefined) {
      shown.current = null;

      return;
    }

    shown.current = { name, preset, x, y };

    if (before?.name !== name || before.preset !== preset) {
      return;
    }

    const moved = { x: before.x - x, y: before.y - y };

    if (moved.x !== 0 || moved.y !== 0) {
      const [left, top, zoom] = store.getState().transform;

      startTransition(async () => {
        await setViewport({ x: left + moved.x * zoom, y: top + moved.y * zoom, zoom });
      });
    }
  }, [name, preset, setViewport, store, x, y]);
}
