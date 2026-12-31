import { useEffect, useState } from 'react';

import type { Canvas } from './canvas.ts';

import { clearPlannedCard, readPlannedCard } from './planned-full-view.ts';

export interface Slides {
  readonly chosenCount: number;
  readonly clearRequest: () => void;
  readonly isChosen: (name: string) => boolean;
  readonly isNextToRequested: (name: string) => boolean;
  // False for one page in the full view, which gets the keys of the person.
  readonly isPresenting: boolean;
  readonly names: readonly string[];
  readonly setIsChosen: (name: string, isChosen: boolean) => void;
  // Shows one card and ends a presentation.
  readonly showCard: (name: string) => void;
  // The slide before the first one is the first one, and the one after the last is the last.
  readonly showNext: () => void;
  readonly showPrevious: () => void;
  readonly startPresentation: () => void;
  // The card that has to fill the window. Its page can still load.
  readonly requestedCard: string | null;
}

// The cards that a presentation shows, in the order of the canvas: the chosen ones, or all of them.
export function useSlides({ cards, name: canvasName }: Pick<Canvas, 'cards' | 'name'>): Slides {
  const [isPresenting, setIsPresenting] = useState(false);
  const [chosenNames, setChosenNames] = useState<ReadonlySet<string>>(new Set());
  const [requestedCard, setRequestedCard] = useState(() => readPlannedCard(canvasName));
  const cardNames = cards.map(({ name }) => name);
  const chosen = cardNames.filter((name) => chosenNames.has(name));
  const names = chosen.length === 0 ? cardNames : chosen;
  const index = requestedCard === null ? -1 : names.indexOf(requestedCard);
  const next = names[index + 1] ?? requestedCard;
  const previous = names[index - 1] ?? requestedCard;

  useEffect(clearPlannedCard, []);

  function showSlide(name: string | null): void {
    setIsPresenting(true);
    setRequestedCard(name);
  }

  function clearRequest(): void {
    setIsPresenting(false);
    setRequestedCard(null);
  }

  // A new version can come without the state.
  if (requestedCard !== null && !cardNames.includes(requestedCard)) {
    clearRequest();
  }

  return {
    chosenCount: chosen.length,
    clearRequest,
    isChosen: (name) => chosenNames.has(name),
    isNextToRequested: (name) => requestedCard !== null && (name === next || name === previous),
    isPresenting,
    names,
    setIsChosen: (name, isChosen) => {
      const change = new Set([name]);

      setChosenNames((others) => (isChosen ? others.union(change) : others.difference(change)));
    },
    showCard: (name) => {
      setIsPresenting(false);
      setRequestedCard(name);
    },
    showNext: () => {
      showSlide(next);
    },
    showPrevious: () => {
      showSlide(previous);
    },
    startPresentation: () => {
      showSlide(names[0] ?? null);
    },
    requestedCard,
  };
}
