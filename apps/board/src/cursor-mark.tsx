import type { Point } from '@soba/bridge';
import type { JSX } from 'react';

import { toPersonStyle } from './person-color.ts';

interface CursorMarkProps {
  readonly color: string;
  readonly name: string;
  readonly point: Point;
}

// The cursor of another person. It keeps its size at each zoom, and it moves smoothly between the
// points that arrive.
export function CursorMark({ color, name, point }: CursorMarkProps): JSX.Element {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 ease-linear motion-safe:transition-transform motion-safe:duration-100"
      style={{ ...toPersonStyle(color), transform: `translate(${point.x}px, ${point.y}px)` }}
    >
      <div className="origin-top-left" style={{ transform: 'scale(calc(1 / var(--zoom)))' }}>
        <svg className="size-5 drop-shadow-sm" viewBox="0 0 20 20">
          <path
            className="fill-(--person) stroke-white"
            d="M1 1l6.2 16.4 2.6-7 7-2.6z"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        </svg>

        <span className="absolute top-4 left-4 max-w-40 truncate rounded-md rounded-tl-xs bg-(--person-strong) px-1.5 py-0.5 text-xs font-medium text-white shadow-sm">
          {name}
        </span>
      </div>
    </div>
  );
}
