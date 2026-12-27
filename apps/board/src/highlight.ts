import { ExternalStore, useExternalStore } from './external-store.ts';

interface Step {
  readonly id: string;
  readonly source: string;
  readonly target: string;
}

type Hovered =
  { readonly card: string; readonly type: 'card' } | { readonly step: Step; readonly type: 'step' };

interface Highlight {
  readonly focusedCard: string | null;
  readonly hovered: Hovered | null;
}

// The parts of a flow under the pointer and under the focus. It stands outside the canvas, so a change
// renders the steps and no page.
const store = new ExternalStore<Highlight>({ focusedCard: null, hovered: null });

export function setFocusedCard(focusedCard: string | null): void {
  store.update({ ...store.state, focusedCard });
}

export function setHoveredCard(card: string): void {
  store.update({ ...store.state, hovered: { card, type: 'card' } });
}

export function setHoveredStep({ id, source, target }: Step): void {
  store.update({ ...store.state, hovered: { step: { id, source, target }, type: 'step' } });
}

export function clearHover(): void {
  store.update({ ...store.state, hovered: null });
}

function isCardOfStep(card: string, { source, target }: Step): boolean {
  return card === source || card === target;
}

function isOnCard(hovered: Hovered, card: string): boolean {
  return hovered.type === 'card' ? hovered.card === card : isCardOfStep(card, hovered.step);
}

// The browser tells nobody that the pointer or the focus left a card that is gone.
export function dropCard(card: string): void {
  const { focusedCard, hovered } = store.state;

  store.update({
    focusedCard: focusedCard === card ? null : focusedCard,
    hovered: hovered !== null && isOnCard(hovered, card) ? null : hovered,
  });
}

export type Emphasis = 'highlighted' | 'normal' | 'quiet';

// A card highlights each of its steps, and the other steps go quiet. The pointer wins over the focus.
export function useStepEmphasis(step: Step): Emphasis {
  return useExternalStore(store, ({ focusedCard, hovered }) => {
    if (hovered?.type === 'step') {
      return hovered.step.id === step.id ? 'highlighted' : 'quiet';
    }

    const card = hovered?.card ?? focusedCard;

    if (card === null) {
      return 'normal';
    }

    return isCardOfStep(card, step) ? 'highlighted' : 'quiet';
  });
}

export function useIsOnHoveredStep(card: string): boolean {
  return useExternalStore(
    store,
    ({ hovered }) => hovered?.type === 'step' && isCardOfStep(card, hovered.step),
  );
}
