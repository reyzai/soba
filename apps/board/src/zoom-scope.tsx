import type { JSX, ReactNode } from 'react';

import { useStore } from '@xyflow/react';

declare module 'react' {
  interface CSSProperties {
    '--label-zoom'?: number;
    '--zoom'?: number;
  }
}

// Under this zoom a text gets smaller with the canvas, so it never covers the card above.
const SMALLEST_LABEL_ZOOM = 0.1;

interface ZoomScopeProps {
  readonly children: ReactNode;
}

// Gives the zoom to CSS as `--zoom`, so a pin keeps its size on the screen and no card renders again while
// the canvas zooms. A name and the text of an arrow take `--label-zoom`.
export function ZoomScope({ children }: ZoomScopeProps): JSX.Element {
  const zoom = useStore(({ transform }) => transform[2]);

  return (
    <div
      className="size-full"
      style={{ '--label-zoom': Math.max(SMALLEST_LABEL_ZOOM, zoom), '--zoom': zoom }}
    >
      {children}
    </div>
  );
}
