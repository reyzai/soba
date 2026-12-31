import type { LinkedState } from './find-linked-state.ts';

// A link in the full view can lead to a page of another canvas. That canvas is new, and opens this card at once.
let plannedCard: LinkedState | null = null;

export function saveFullViewCard(card: LinkedState): void {
  plannedCard = card;
}

export function isFullViewPlanned(): boolean {
  return plannedCard !== null;
}

// The card of the link, when the canvas shows its page.
export function readPlannedCard(canvasName: string): string | null {
  return plannedCard?.screen === canvasName ? plannedCard.state : null;
}

export function clearPlannedCard(): void {
  plannedCard = null;
}
