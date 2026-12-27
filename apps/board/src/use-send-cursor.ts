import { POINTER_INTERVAL_MS, Throttle } from '@soba/bridge';
import { useReactFlow } from '@xyflow/react';
import { useEffect, useEffectEvent } from 'react';

import type { PageMessageEvent } from './page-messages.ts';
import type { LiveCursor } from './room-state.ts';

import { findOpenPage } from './open-page.ts';
import { room } from './room.ts';
import { settings } from './settings.ts';
import { usePageRects } from './use-page-rects.ts';

interface CursorScope {
  readonly canvas: string;
  readonly fullViewCard: string | null;
  // The name of the size.
  readonly viewport: string;
}

// The cover of the Comment mode keeps the pointer from a page in the full view.
function findCoverCursor(
  { clientX, clientY, target }: PointerEvent,
  { canvas, fullViewCard, viewport }: CursorScope,
): LiveCursor | null {
  const page = findOpenPage();
  const box = page?.querySelector('iframe')?.getBoundingClientRect();
  const isOnPage = target instanceof Node && page?.contains(target) === true;

  if (!box || fullViewCard === null || !isOnPage) {
    return null;
  }

  const { height, left, top, width } = box;

  return {
    canvas,
    page: { card: fullViewCard, height, width },
    viewport,
    x: clientX - left,
    y: clientY - top,
  };
}

// Tells the others where this person points, on the canvas or in a page.
export function useSendCursor(scope: CursorScope): void {
  const { canvas, fullViewCard, viewport } = scope;
  const findPageRect = usePageRects();
  const { screenToFlowPosition } = useReactFlow();

  // The header and the toolbar are no part of the canvas.
  const findCanvasCursor = useEffectEvent((event: PointerEvent): LiveCursor | null => {
    const { clientX: x, clientY: y, target } = event;

    if (fullViewCard !== null) {
      return findCoverCursor(event, scope);
    }

    if (!(target instanceof Element) || target.closest('.react-flow__pane, article') === null) {
      return null;
    }

    const point = screenToFlowPosition({ x, y });
    const card = target.closest<HTMLElement>('[data-card-name]')?.dataset['cardName'];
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
  });

  const findPageCursor = useEffectEvent((event: PageMessageEvent): LiveCursor | null => {
    const { frame, message } = event;
    const card = frame.closest<HTMLElement>('[data-card-name]')?.dataset['cardName'] ?? '';

    if (message.type !== 'pointer' || message.at === null || card === '') {
      return null;
    }

    const { page, point } = message.at;

    return { ...point, canvas, page: { ...page, card }, viewport };
  });

  useEffect(() => {
    const cursors = new Throttle(POINTER_INTERVAL_MS, (cursor: LiveCursor | null) => {
      room.sendCursor(settings.state.isMyCursorShown ? cursor : null);
    });

    const untilUnmount = new AbortController();
    const { signal } = untilUnmount;

    function hideCursor(): void {
      cursors.send(null);
    }

    globalThis.addEventListener(
      'pointermove',
      (event) => {
        cursors.send(findCanvasCursor(event));
      },
      { passive: true, signal },
    );

    globalThis.addEventListener(
      'page-message',
      (event) => {
        if (event.message.type === 'pointer') {
          cursors.send(findPageCursor(event));
        }
      },
      { signal },
    );

    document.documentElement.addEventListener('pointerleave', hideCursor, { signal });

    return (): void => {
      untilUnmount.abort();
      cursors.cancel();
      room.sendCursor(null);
    };
  }, []);
}
