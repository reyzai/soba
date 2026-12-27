import type { CanvasKeyOptions } from './canvas-action.ts';
import type { PageMessage } from './messages.ts';

import { isSharedKey, takeCanvasKey } from './canvas-action.ts';

interface CanvasInput {
  readonly readKeyOptions: () => CanvasKeyOptions;
  readonly sendMessage: (message: PageMessage) => void;
}

// Sends the keys and the zoom wheel of the canvas to the board, while the focus or the pointer is in
// the page.
export function sendCanvasInput({ readKeyOptions, sendMessage }: CanvasInput): void {
  function sendKey(event: KeyboardEvent): void {
    const action = takeCanvasKey(event, readKeyOptions());

    if (action !== undefined) {
      sendMessage({ action, type: 'action' });
    }
  }

  function sendUnusedKey(event: KeyboardEvent): void {
    if (!event.defaultPrevented) {
      sendKey(event);
    }
  }

  function handleKey(event: KeyboardEvent): void {
    if (isSharedKey(event)) {
      // The page can use the key itself. A listener added now runs after each one of the page.
      globalThis.addEventListener('keydown', sendUnusedKey, { once: true });
    } else {
      sendKey(event);
    }
  }

  function sendZoom(event: WheelEvent): void {
    const { clientX, clientY, ctrlKey, deltaY, metaKey } = event;

    // A pinch on a trackpad comes as a wheel with Ctrl.
    if (ctrlKey || metaKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      sendMessage({ deltaY, isPinch: ctrlKey, type: 'zoom', x: clientX, y: clientY });
    }
  }

  globalThis.addEventListener('keydown', handleKey, { capture: true });
  globalThis.addEventListener('keyup', sendKey, { capture: true });
  globalThis.addEventListener('wheel', sendZoom, { capture: true, passive: false });
}
