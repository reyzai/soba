import type { Point } from '@soba/bridge';
import type { JSX } from 'react';

import { Kbd } from '@soba/ui/components/ui/kbd';

interface CoverMarkProps {
  readonly action: 'comment' | 'edit';
  readonly point: Point;
}

// Where Enter places a pin or opens a text. It keeps its size on the screen at each zoom.
export function CoverMark({ action, point }: CoverMarkProps): JSX.Element {
  return (
    <span className="absolute size-0" style={{ left: point.x, top: point.y }}>
      <span className="relative block size-0" style={{ transform: 'scale(calc(1 / var(--zoom)))' }}>
        <span className="absolute -top-3 -left-3 size-6 rounded-full border-2 border-background bg-primary/20 ring-2 ring-primary" />

        <span className="absolute top-4 left-4 flex w-max items-center gap-1 rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10">
          <Kbd>← ↑ ↓ →</Kbd> to move
          <Kbd>Enter</Kbd> to {action}
        </span>
      </span>
    </span>
  );
}
