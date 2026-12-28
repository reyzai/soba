import type { JSX } from 'react';

import type { CanvasCard } from './canvas.ts';

import { useBoard } from './board-context.ts';
import { StateChangeBadge } from './state-change-badge.tsx';

interface CardChangeBadgeProps {
  readonly card: CanvasCard;
}

// Says that the state of a card is new, changed or removed. The page from before says only that it is removed.
export function CardChangeBadge({ card }: CardChangeBadgeProps): JSX.Element | null {
  const { id, isBaseline } = card;
  const { changes } = useBoard();
  const change = changes?.states.get(id);
  const isShown = change !== undefined && (!isBaseline || change === 'removed');

  return isShown ? <StateChangeBadge change={change} /> : null;
}
