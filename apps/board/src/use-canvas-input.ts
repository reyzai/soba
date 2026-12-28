import type { CanvasAction } from '@soba/bridge';

import { takeCanvasKey } from '@soba/bridge';
import { useEffect, useEffectEvent } from 'react';

import type { PageMessageEvent } from './page-messages.ts';
import type { CanvasMode } from './use-canvas-mode.ts';

import { findOpenPage, isFullView } from './open-page.ts';
import { hasOpenPopup } from './open-popover.ts';

const POPUPS = '[role=alertdialog], [role=dialog], [role=listbox], [role=menu]';

interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Turn {
  readonly deltaY: number;
  // A pinch on a trackpad comes as a wheel with Ctrl.
  readonly isPinch: boolean;
}

interface CanvasInput {
  readonly hasComments: boolean;
  // A page fills the window, or does so as soon as it is loaded.
  readonly hasFullView: boolean;
  readonly mode: CanvasMode;
  readonly onAction: (action: CanvasAction) => void;
  // Runs for Escape when no mode, page or popup is left to close.
  readonly onBack: () => void;
  readonly onZoom: (turn: Turn, point: Point) => void;
}

function isIn({ target }: Event, selector: string): boolean {
  return target instanceof Element && target.closest(selector) !== null;
}

// A story can make a message up. So a page behind the open one does nothing, and no page starts a
// presentation.
function canAct(frame: HTMLIFrameElement, action: CanvasAction): boolean {
  const openPage = findOpenPage();

  return openPage === null
    ? action !== 'next-state' && action !== 'previous-state'
    : openPage.contains(frame);
}

// The point on the board. A frame on the canvas has the scale of the zoom.
function toBoardPoint({ x, y }: Point, frame: HTMLIFrameElement): Point {
  const { left, top, width } = frame.getBoundingClientRect();
  const scale = width / frame.offsetWidth;

  return { x: left + x * scale, y: top + y * scale };
}

// Hears the keys and the zoom wheel of the canvas, also while the pointer or the focus is in a page.
export function useCanvasInput(input: CanvasInput): void {
  const { hasComments, hasFullView, mode, onAction, onBack, onZoom } = input;

  const takeKey = useEffectEvent((event: KeyboardEvent) => {
    // The arrow keys move the mark on the cover of a page, and they move inside a group of buttons.
    const isOtherArrow =
      event.key.startsWith('Arrow') &&
      (mode === 'comment' || mode === 'text' || isIn(event, '[role=group]'));

    // A menu or a dialog of the board has its own keys.
    const action =
      isOtherArrow || isIn(event, POPUPS)
        ? undefined
        : takeCanvasKey(event, { hasComments, mode: hasFullView ? 'full-screen' : mode });

    if (action !== undefined) {
      onAction(action);
    } else if (event.type === 'keydown' && event.key === 'Escape' && !hasOpenPopup()) {
      onBack();
    }
  });

  const takeWheel = useEffectEvent((event: WheelEvent) => {
    const { clientX: x, clientY: y, ctrlKey, deltaY, metaKey } = event;

    if (isIn(event, '.react-flow') && (ctrlKey || metaKey)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      onZoom({ deltaY, isPinch: ctrlKey }, { x, y });
    }
  });

  const takeMessage = useEffectEvent(({ frame, message }: PageMessageEvent) => {
    if (message.type === 'action') {
      if (canAct(frame, message.action)) {
        onAction(message.action);
      }
    } else if (message.type === 'zoom' && !isFullView()) {
      onZoom(message, toBoardPoint(message, frame));
    }
  });

  useEffect(() => {
    const untilUnmount = new AbortController();
    const { signal } = untilUnmount;

    globalThis.addEventListener('keydown', takeKey, { capture: true, signal });
    globalThis.addEventListener('keyup', takeKey, { capture: true, signal });
    globalThis.addEventListener('wheel', takeWheel, { capture: true, passive: false, signal });
    globalThis.addEventListener('page-message', takeMessage, { signal });

    return (): void => {
      untilUnmount.abort();

      // A card that has the focus takes it away when another canvas takes the place of its own. The
      // keyboard then goes on at the start of the states, and not at the start of the board.
      if (document.activeElement === document.body) {
        document.querySelector('main')?.focus({ preventScroll: true });
      }
    };
  }, []);
}
