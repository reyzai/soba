import type { Rect } from '@xyflow/react';

import { getViewportForBounds, useReactFlow, useStoreApi } from '@xyflow/react';
import { startTransition } from 'react';

import { readStepTime } from './flight-time.ts';
import { MAX_ZOOM, MIN_ZOOM } from './use-zoom.ts';

// Shows a part of the canvas as a whole. A window of another shape shows more around it.
export function useShowArea(): (area: Rect) => void {
  const { setViewport } = useReactFlow();
  const store = useStoreApi();

  return (area) => {
    const { height, width } = store.getState();
    const view = getViewportForBounds(area, width, height, MIN_ZOOM, MAX_ZOOM, 0);

    startTransition(async () => {
      await setViewport(view, { duration: readStepTime() });
    });
  };
}
