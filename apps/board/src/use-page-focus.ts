import { useEffect, useEffectEvent } from 'react';

import type { CanvasMode } from './use-canvas-mode.ts';

import { focusOpenPage } from './open-page.ts';
import { room } from './room.ts';

interface PageFocusOptions {
  readonly isPresenting: boolean;
  readonly mode: CanvasMode;
  // The frame of the open page, once its story is there.
  readonly openFrame: HTMLIFrameElement | undefined;
}

// Gives the keys to the page that fills the window. A follower keeps their own focus. In the Comment mode the cover
// over the page has the keys.
export function usePageFocus({ isPresenting, mode, openFrame }: PageFocusOptions): void {
  const givePageFocus = useEffectEvent(() => {
    // The page can come late, and the person then keeps the button of the header that they pressed.
    const isInHeader = document.activeElement?.closest('section') instanceof HTMLElement;

    if (
      !isPresenting &&
      !isInHeader &&
      room.state.followedId === null &&
      mode !== 'comment' &&
      mode !== 'text'
    ) {
      focusOpenPage();
    }
  });

  useEffect(() => {
    if (openFrame !== undefined) {
      givePageFocus();
    }
  }, [openFrame]);
}
