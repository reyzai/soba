import type { Point, Size } from '@soba/bridge';
import type { JSX, ReactNode } from 'react';

import { toLastPosition } from './board-thread.ts';

interface PinPlaceProps {
  // Where the element is now.
  readonly at: Point | undefined;
  readonly children: ReactNode;
  // The page and the point of the comment.
  readonly page: Size | undefined;
  readonly point: Point;
}

// Holds a pin at its place on the page. The pin keeps its size on the screen at each zoom.
export function PinPlace({ at, children, page, point }: PinPlaceProps): JSX.Element {
  const position =
    at === undefined
      ? toLastPosition(point, page)
      : { left: `clamp(0px, ${at.x}px, 100%)`, top: `clamp(0px, ${at.y}px, 100%)` };

  return (
    <div className="absolute size-0" style={position}>
      <div className="size-0" style={{ transform: 'scale(calc(1 / var(--zoom)))' }}>
        {children}
      </div>
    </div>
  );
}
