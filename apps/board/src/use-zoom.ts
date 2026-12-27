import { useReactFlow, useStoreApi } from '@xyflow/react';
import { startTransition } from 'react';

import type { Turn } from './use-canvas-input.ts';

import { readFlightTime } from './flight-time.ts';

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 2;

// The powers of two that one pixel of the wheel adds. A pinch comes with small steps. The limit keeps
// the notch of a mouse wheel small.
const PINCH_SPEED = 0.015;
const WHEEL_SPEED = 0.002;
const LONGEST_WHEEL_STEP = 0.25;

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Zoom {
  // Multiplies the zoom.
  readonly changeZoom: (factor: number) => void;
  // Zooms at a point of the window, so the page under the pointer stays there.
  readonly changeZoomByWheel: (turn: Turn, point: Point) => void;
  readonly resetZoom: () => void;
}

export function useZoom(): Zoom {
  const { setViewport } = useReactFlow();
  const store = useStoreApi();

  // The point of the canvas stays where it is.
  function setZoom(wanted: number, point: Point, duration: number): void {
    const [left, top, now] = store.getState().transform;
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, wanted));
    const x = point.x - ((point.x - left) * zoom) / now;
    const y = point.y - ((point.y - top) * zoom) / now;

    startTransition(async () => {
      await setViewport({ x, y, zoom }, { duration });
    });
  }

  function setZoomAtMiddle(wanted: number): void {
    const { height, width } = store.getState();

    setZoom(wanted, { x: width / 2, y: height / 2 }, readFlightTime());
  }

  return {
    changeZoom: (factor) => {
      setZoomAtMiddle(store.getState().transform[2] * factor);
    },
    changeZoomByWheel: ({ deltaY, isPinch }, point) => {
      const { domNode, transform } = store.getState();

      if (domNode === null) {
        return;
      }

      const { left, top } = domNode.getBoundingClientRect();
      const step = -deltaY * (isPinch ? PINCH_SPEED : WHEEL_SPEED);
      const power = Math.min(LONGEST_WHEEL_STEP, Math.max(-LONGEST_WHEEL_STEP, step));

      setZoom(transform[2] * 2 ** power, { x: point.x - left, y: point.y - top }, 0);
    },
    resetZoom: () => {
      setZoomAtMiddle(1);
    },
  };
}
