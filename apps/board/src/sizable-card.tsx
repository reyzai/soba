import type { JSX, ReactNode } from 'react';

import { useState } from 'react';

import type { CanvasCard } from './canvas.ts';
import type { Edge, HeldEdge } from './resize-handle.tsx';

import { useBoard } from './board-context.ts';
import { toCardSize } from './place-states.ts';
import { ResizeHandle } from './resize-handle.tsx';
import { toFreeSize, toPresetSize } from './screen-size.ts';
import { SizeLabel } from './size-label.tsx';

interface SizableCardProps {
  readonly card: CanvasCard;
  readonly children: ReactNode;
  readonly hasHandles: boolean;
  readonly isBusy: boolean;
}

// The box of a card, with handles at its edges that change the size of the page. While a person holds one,
// only this card has the new size, and the others get it after that. At full height a card has the height of its
// content, so only its width changes.
export function SizableCard(props: SizableCardProps): JSX.Element {
  const { card, children, hasHandles, isBusy } = props;
  const { name, view } = card;
  const { changeView } = useBoard();
  const [held, setHeld] = useState<HeldEdge | null>(null);
  const size = view.viewport;
  const { height, isFullHeight, preset, width } = size;
  const heldCard = held && toCardSize(held.page);

  function renderHandle(edge: Edge, label?: string): JSX.Element {
    return (
      <ResizeHandle
        edge={edge}
        isHeld={held?.edge === edge}
        label={label}
        onHold={setHeld}
        page={held?.page ?? { height, width }}
        onReset={() => {
          changeView({ viewport: toPresetSize(preset, isFullHeight) });
        }}
        onResize={(page) => {
          changeView({ viewport: toFreeSize(size, page) });
        }}
      />
    );
  }

  return (
    <article
      aria-busy={isBusy}
      className="group/state pointer-events-auto relative size-full"
      data-card-name={name}
      style={{ height: isFullHeight ? undefined : heldCard?.height, width: heldCard?.width }}
    >
      {children}
      {hasHandles && renderHandle('right', `Width of ${name}`)}
      {hasHandles && !isFullHeight && renderHandle('bottom', `Height of ${name}`)}
      {hasHandles && !isFullHeight && renderHandle('corner')}

      {held !== null && (
        <SizeLabel
          edge={held.edge}
          isFullHeight={isFullHeight}
          offset={held.offset}
          page={held.page}
        />
      )}
    </article>
  );
}
