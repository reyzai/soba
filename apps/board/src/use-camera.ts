import type { Node, ReactFlowInstance, Rect, Viewport } from '@xyflow/react';

import { getViewportForBounds, useReactFlow, useStore, useStoreApi } from '@xyflow/react';
import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import type { StepFlowEdge } from './step-edge.tsx';

import { readFlightTime } from './flight-time.ts';
import { listPickedCards, readPlace, toCanvasName } from './place.ts';
import { room } from './room.ts';
import { MAX_ZOOM, MIN_ZOOM } from './use-zoom.ts';

// Under this zoom a desktop screen is narrower than 216 px, and two states look the same.
const READABLE_ZOOM = 0.15;

// A page with too many states opens at this zoom, on its first state.
const OPENING_ZOOM = 0.35;

// The names stand over their states, and the zoom controls stand at the bottom.
const PADDING = { bottom: '64px', top: '48px', x: '24px' } as const;
const OPENING_CORNER = { x: 24, y: 48 };

export interface Camera {
  readonly fitAll: () => void;
  readonly hasOpened: boolean;
  readonly showState: (name: string) => void;
}

function toRect({ height = 0, position, width = 0 }: Node): Rect {
  return { ...position, height, width };
}

// The cards and the steps. A step goes above the first row or beside the first column, and its text stands
// where it is the farthest from the cards.
function findAllBounds(canvas: ReactFlowInstance<Node, StepFlowEdge>): Rect {
  const { height, width, x, y } = canvas.getNodesBounds(canvas.getNodes());
  const labels = canvas.getEdges().flatMap(({ data }) => data?.route.label ?? []);
  const left = Math.min(x, ...labels.map((label) => label.x - label.width / 2));
  const top = Math.min(y, ...labels.map((label) => label.y));

  return { height: height + y - top, width: width + x - left, x: left, y: top };
}

// Opens the page with all its states in view, or with the state of the address, and again when the person
// picks another configured size. Then it follows each visit of a place.
export function useCamera(canvasName: string, preset: string): Camera {
  const canvas = useReactFlow<Node, StepFlowEdge>();
  const { getNode, setViewport } = canvas;
  const store = useStoreApi();
  const isMeasured = useStore(({ height, width }) => height > 0 && width > 0);
  const [openedPreset, setOpenedPreset] = useState<string>();

  function fitBounds(bounds: Rect, maxZoom: number): Viewport {
    const { height, width } = store.getState();

    return getViewportForBounds(bounds, width, height, MIN_ZOOM, maxZoom, PADDING);
  }

  function findView(cards: readonly string[]): Viewport {
    const [node] = cards.flatMap((name) => getNode(name) ?? []);

    if (node !== undefined) {
      return fitBounds(toRect(node), MAX_ZOOM);
    }

    const view = fitBounds(findAllBounds(canvas), 1);

    return view.zoom < READABLE_ZOOM ? { ...OPENING_CORNER, zoom: OPENING_ZOOM } : view;
  }

  function moveCanvas(view: Viewport, duration: number): void {
    startTransition(async () => {
      await setViewport(view, { duration });
    });
  }

  const openPage = useEffectEvent((shown: string) => {
    startTransition(async () => {
      await setViewport(findView(listPickedCards()));
      setOpenedPreset(shown);
    });
  });

  const showPlace = useEffectEvent(() => {
    // The view of the followed person says where the canvas stands.
    if (room.state.followedId !== null) {
      return;
    }

    const { screen, ...place } = readPlace();

    if (screen === null || toCanvasName({ ...place, screen }) === canvasName) {
      moveCanvas(findView(listPickedCards()), readFlightTime());
    }
  });

  useEffect(() => {
    if (isMeasured) {
      openPage(preset);
    }
  }, [isMeasured, preset]);

  useEffect(() => {
    const untilUnmount = new AbortController();

    globalThis.addEventListener('hashchange', showPlace, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, []);

  return {
    fitAll: () => {
      moveCanvas(fitBounds(findAllBounds(canvas), 1), readFlightTime());
    },
    hasOpened: openedPreset === preset,
    // Moves the canvas only when a part of the state is out of view.
    showState: (name) => {
      const node = getNode(name);

      if (node === undefined) {
        return;
      }

      const { height, transform, width } = store.getState();
      const [left, top, zoom] = transform;
      const rect = toRect(node);
      const x = rect.x * zoom + left;
      const y = rect.y * zoom + top;
      const isInWidth = x >= 0 && x + rect.width * zoom <= width;
      const isInHeight = y >= 0 && y + rect.height * zoom <= height;

      if (!isInWidth || !isInHeight) {
        const middle = {
          x: width / 2 - (rect.x + rect.width / 2) * zoom,
          y: height / 2 - (rect.y + rect.height / 2) * zoom,
        };

        moveCanvas({ ...middle, zoom }, readFlightTime());
      }
    },
  };
}
