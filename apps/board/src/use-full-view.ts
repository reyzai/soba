import { startTransition, useEffect, useRef, useState } from 'react';

import type { LoadResult } from './load-states.ts';
import type { CanvasMode } from './use-canvas-mode.ts';
import type { Slides } from './use-slides.ts';
import type { LoadResults } from './use-state-loads.ts';

import { listPickedCards } from './place.ts';
import { findLeaderId } from './room-state.ts';
import { useRoom } from './room.ts';
import { useOpenPage } from './use-open-page.ts';

declare global {
  interface Navigator {
    readonly keyboard?: { readonly lock: (codes: readonly string[]) => Promise<void> };
  }
}

function measureToMiddle({ frame }: LoadResult): number {
  const { height, left, top, width } = frame.getBoundingClientRect();

  return Math.hypot(left + width / 2 - innerWidth / 2, top + height / 2 - innerHeight / 2);
}

// The state under the pointer, then the picked state, then the state nearest the middle.
export function findTargetState(results: LoadResults): string | undefined {
  const pointed = document.querySelector<HTMLElement>('[data-card-name]:hover');
  const picked = listPickedCards().find((name) => results.has(name));

  // The person means this page also while it is empty.
  if (pointed !== null) {
    return pointed.dataset['cardName'];
  }

  if (picked !== undefined) {
    return picked;
  }

  const [nearest] = [...results].toSorted(
    ([, one], [, other]) => measureToMiddle(one) - measureToMiddle(other),
  );

  return nearest?.[0];
}

// A browser keeps Escape for itself in full screen, and gives it to a page that asks for it. Chrome and
// Edge take the second call, and new versions of Firefox and Safari take the option of the first one.
async function requestScreen(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen({ keyboardLock: 'browser' });
    await navigator.keyboard?.lock(['Escape']);
  } catch {
    // A tab in the background and some web views refuse. The page then fills the window.
  }
}

interface FullViewOptions {
  readonly mode: CanvasMode;
  readonly results: LoadResults;
  readonly slides: Slides;
}

export interface FullView {
  // Without a name it shows the state that `findTargetState` finds.
  readonly enterFullView: (name?: string) => void;
  readonly exitFullView: () => void;
  // The card that fills the window.
  readonly fullViewCard: string | null;
  // A card fills the window, or does so as soon as its page is loaded.
  readonly isOn: boolean;
  // Says which card comes next, while its page loads.
  readonly slideNote: string | null;
  // Tells a screen reader which card the window shows. A page with the focus says its own name.
  readonly slideTitle: string | null;
  readonly startPresentation: () => void;
}

// Says which card fills the window: one page, or the slide of a presentation.
export function useFullView({ mode, results, slides }: FullViewOptions): FullView {
  const { clearRequest, isPresenting, names, showCard, requestedCard } = slides;
  const [shownCard, setShownCard] = useState<string | null>(null);
  const isFollowing = useRoom((room) => findLeaderId(room) !== null);
  const isReady = requestedCard !== null && results.has(requestedCard);
  // The page before stays until the requested one is ready.
  const earlierCard = requestedCard === null ? null : shownCard;
  const fullViewCard = isReady ? requestedCard : earlierCard;

  if (fullViewCard !== shownCard) {
    setShownCard(fullViewCard);
  }

  // The button of each card has this function, so it stays the same after each load.
  const latestResults = useRef(results);

  useEffect(() => {
    latestResults.current = results;
  }, [results]);

  // The browser allows its full screen only just after a press, and a page can load for longer.
  async function openBrowserScreen(name: string | undefined): Promise<void> {
    if (name !== undefined && latestResults.current.has(name)) {
      await requestScreen();
    }
  }

  function enterFullView(chosenName?: string): void {
    const name = chosenName ?? findTargetState(latestResults.current);

    if (name === undefined) {
      return;
    }

    startTransition(async () => {
      await openBrowserScreen(name);
      showCard(name);
    });
  }

  function startPresentation(): void {
    startTransition(async () => {
      await openBrowserScreen(names[0]);
      slides.startPresentation();
    });
  }

  function describeSlide(card: string): string | null {
    if (isPresenting) {
      return `${card}, ${names.indexOf(card) + 1} of ${names.length}`;
    }

    return isFollowing ? card : null;
  }

  useOpenPage({ fullViewCard, isPresenting, mode, results });

  return {
    enterFullView,
    exitFullView: clearRequest,
    fullViewCard,
    isOn: requestedCard !== null,
    slideNote: requestedCard === fullViewCard ? null : `Loading ${requestedCard}`,
    slideTitle: fullViewCard === null ? null : describeSlide(fullViewCard),
    startPresentation,
  };
}
