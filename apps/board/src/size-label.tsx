import type { Dimensions } from '@xyflow/react';
import type { JSX } from 'react';

import { cva } from 'class-variance-authority';

import type { Edge, HeldEdge } from './resize-handle.tsx';

import { describeFreeSize } from './screen-size.ts';

// It lies on the page beside the pointer, so the edge of the window and the next card never cover it.
const labelVariants = cva('absolute p-3', {
  variants: {
    edge: {
      bottom: '-translate-x-1/2 -translate-y-full',
      corner: '-translate-x-full -translate-y-full',
      right: '-translate-x-full -translate-y-1/2',
    },
  },
});

interface SizeLabelProps {
  readonly edge: Edge;
  readonly isFullHeight: boolean;
  // Where the pointer took the edge, in pixels of the canvas. A key takes it in its middle.
  readonly offset: HeldEdge['offset'];
  readonly page: Dimensions;
}

export function SizeLabel({ edge, isFullHeight, offset, page }: SizeLabelProps): JSX.Element {
  const along = offset === null ? '50%' : `${offset}px`;

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute origin-top-left"
      style={{
        left: edge === 'bottom' ? along : '100%',
        top: edge === 'right' ? along : '100%',
        transform: 'scale(calc(1 / var(--zoom)))',
      }}
    >
      <div className={labelVariants({ edge })}>
        <span className="block rounded-full bg-toolbar px-2.5 py-1 text-xs font-medium whitespace-nowrap tabular-nums shadow-raised backdrop-blur-xl forced-colors:border">
          {describeFreeSize(page, isFullHeight)}
        </span>
      </div>
    </div>
  );
}
