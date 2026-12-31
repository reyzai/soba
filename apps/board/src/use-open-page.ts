import { startTransition, useEffect, useEffectEvent } from 'react';

import type { CanvasMode } from './use-canvas-mode.ts';
import type { FullView } from './use-full-view.ts';
import type { Slides } from './use-slides.ts';
import type { LoadResults } from './use-state-loads.ts';

import { openLayer } from './layers.ts';
import { closeLoadingLayer, openLoadingLayer } from './loading-layer.ts';
import { onPageMount } from './on-page-mount.ts';
import { findOpenPage, findPage } from './open-page.ts';
import { sendMode } from './page-messages.ts';
import { isFullViewPlanned } from './planned-full-view.ts';
import { room } from './room.ts';
import { usePageFocus } from './use-page-focus.ts';

interface OpenPageOptions extends Pick<FullView, 'fullViewCard'>, Pick<Slides, 'isPresenting'> {
  readonly mode: CanvasMode;
  readonly results: LoadResults;
}

// The part that takes the focus after a page: the one that had it before, or the card of the page when that
// part is on another card or in a page.
function findNextHolder(before: Element | null): HTMLElement | null {
  const card = findOpenPage()?.closest('[data-card-name]') ?? null;
  const cardBefore = before?.closest('[data-card-name]') ?? card;

  const canReturn =
    before instanceof HTMLElement &&
    before !== document.body &&
    !(before instanceof HTMLIFrameElement) &&
    cardBefore === card;

  return canReturn ? before : (card?.querySelector<HTMLElement>('header :is(a, button)') ?? null);
}

// In the Hand mode, a page that keeps the focus would take the keys of the canvas. A person who uses the
// page stays in it.
function returnFocus(before: Element | null, mode: CanvasMode): void {
  const { activeElement } = document;
  const isInPage = activeElement instanceof HTMLIFrameElement;

  const isFree =
    activeElement === before ||
    activeElement === document.body ||
    (isInPage && mode !== 'interact');

  // The followed person moves the canvas, and a focus on a card would move it too.
  const holder = room.state.followedId === null ? findNextHolder(before) : null;

  if (isFree && holder !== null) {
    holder.focus({ preventScroll: true });
  } else if (isFree && isInPage) {
    activeElement.blur();
  }
}

// Shows one card above the board, as an open popover. A popover stays where it is in the document,
// so its page never loads again, and the zoom of the canvas does not reach it.
export function useOpenPage(options: OpenPageOptions): void {
  const { fullViewCard, isPresenting, mode, results } = options;
  const isOpen = fullViewCard !== null;

  const leaveScreen = useEffectEvent((before: Element | null) => {
    returnFocus(before, mode);

    if (document.fullscreenElement !== null && !isFullViewPlanned()) {
      startTransition(async () => {
        await document.exitFullscreen();
      });
    }
  });

  const openPage = useEffectEvent((name: string) => {
    const page = findPage(name);
    const frame = results.get(name)?.frame;

    if (page === null) {
      return;
    }

    // A page that loads goes on in the full view.
    closeLoadingLayer(page);
    page.setAttribute('popover', 'manual');
    openLayer(page);

    if (frame !== undefined) {
      sendMode(frame, mode);
    }

    // A field of a slide would take the arrow keys, so the focus leaves the page until a press in it. A
    // person can press a button of the header again.
    const { activeElement } = document;

    if (isPresenting && activeElement instanceof HTMLElement && !activeElement.closest('section')) {
      activeElement.blur();
    }
  });

  const closePage = useEffectEvent((name: string) => {
    const page = findOpenPage();
    const frame = page?.querySelector('iframe');

    if (page && frame) {
      page.hidePopover();
      page.removeAttribute('popover');
      sendMode(frame, mode);

      // Its page still loads, and gets no animation frames out of view.
      if (!results.has(name) && frame.hasAttribute('src')) {
        openLoadingLayer(page);
      }
    }
  });

  // This one runs before the page takes the focus, and once for all slides.
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const before = document.activeElement;

    return (): void => {
      leaveScreen(before);
    };
  }, [isOpen]);

  useEffect(() => {
    if (fullViewCard === null) {
      return undefined;
    }

    const stopWait = onPageMount(fullViewCard, () => {
      openPage(fullViewCard);
    });

    return (): void => {
      stopWait();
      closePage(fullViewCard);
    };
  }, [fullViewCard]);

  usePageFocus({
    isPresenting,
    mode,
    openFrame: fullViewCard === null ? undefined : results.get(fullViewCard)?.frame,
  });
}
