import type { Point } from '@soba/bridge';

import { useReactFlow, useStoreApi } from '@xyflow/react';
import { useEffect, useEffectEvent, useRef } from 'react';

import type { CursorScope } from './find-cursor.ts';
import type { PageMessageEvent } from './page-messages.ts';
import type { LiveCursor } from './room-state.ts';

import { findFullViewCursor, findNearestPoint, findPageCursor } from './find-cursor.ts';
import { myCursor } from './my-cursor.ts';
import { usePageRects } from './use-page-rects.ts';

// Tells the others where this person points, on the canvas or in a page.
export function useSendCursor(scope: CursorScope): void {
  const { canvas, fullViewCard, viewport } = scope;
  const findPageRect = usePageRects();
  const { screenToFlowPosition } = useReactFlow();
  const store = useStoreApi();

  // Null while the pointer is in a page, which has its own events.
  const pointer = useRef<Point | null>(null);

  function findCanvasCursor(at: Point, target: EventTarget | null): LiveCursor | null {
    const box = store.getState().domNode?.getBoundingClientRect();

    if (fullViewCard !== null || box === undefined) {
      return findFullViewCursor(at, scope);
    }

    const point = screenToFlowPosition(findNearestPoint(at, box));

    const card =
      target instanceof Element
        ? target.closest<HTMLElement>('[data-card-name]')?.dataset['cardName']
        : undefined;

    const pageRect = card === undefined ? undefined : findPageRect(card);

    if (card === undefined || pageRect === undefined) {
      return { ...point, canvas, page: null, viewport };
    }

    const { height, width } = pageRect;

    return {
      canvas,
      page: { card, height, width },
      viewport,
      x: point.x - pageRect.x,
      y: point.y - pageRect.y,
    };
  }

  const takePointer = useEffectEvent(({ clientX: x, clientY: y, target }: PointerEvent) => {
    pointer.current = { x, y };
    myCursor.move(findCanvasCursor({ x, y }, target));
  });

  // The canvas moves under a pointer that rests, also when it opens.
  const takeCanvasMove = useEffectEvent(() => {
    if (pointer.current !== null) {
      const { x, y } = pointer.current;

      myCursor.move(findCanvasCursor({ x, y }, document.elementFromPoint(x, y)));
    }
  });

  const takePageMessage = useEffectEvent((event: PageMessageEvent) => {
    const cursor = findPageCursor(event, scope);

    if (cursor !== null) {
      pointer.current = null;
      myCursor.move(cursor);
    }
  });

  useEffect(() => {
    const untilUnmount = new AbortController();
    const { signal } = untilUnmount;
    const stopWatch = myCursor.watchNewPeople();

    const stopCanvas = store.subscribe(({ transform }, before) => {
      if (transform !== before.transform) {
        takeCanvasMove();
      }
    });

    globalThis.addEventListener('pointermove', takePointer, { passive: true, signal });
    globalThis.addEventListener('page-message', takePageMessage, { signal });

    return (): void => {
      untilUnmount.abort();
      stopCanvas();
      stopWatch();
      myCursor.hide();
    };
  }, [store]);
}
