import type { Dimensions } from '@xyflow/react';
import type { CSSProperties, JSX, KeyboardEvent, PointerEvent } from 'react';

import { PAGE_LIMITS } from '@soba/config';
import { Separator } from '@soba/ui/components/ui/separator';
import { cn } from '@soba/ui/lib/utils';
import { useReactFlow } from '@xyflow/react';
import { cva } from 'class-variance-authority';
import { useRef } from 'react';

import { clampPageSize } from './screen-size.ts';
import { toSnappedSize } from './to-snapped-size.ts';

const KEY_STEP = 16;

// How near on the screen a drag comes to a configured size before the page takes it.
const SNAP_DISTANCE = 8;

export type Edge = 'bottom' | 'corner' | 'right';

// The whole edge takes the pointer, and a short grip in its middle shows where it is.
const handleVariants = cva(
  cn(
    'nopan absolute origin-top-left touch-none bg-transparent outline-none',
    'before:absolute before:inset-0 before:m-auto before:rounded-full before:bg-foreground/35',
    'hover:before:bg-foreground/60 focus-visible:before:bg-ring active:before:bg-foreground/60',
    'contrast-more:before:bg-foreground forced-colors:before:outline',
  ),
  {
    variants: {
      edge: {
        bottom: 'top-full left-0 cursor-ns-resize before:h-1 before:w-10 data-horizontal:h-4',
        corner: 'top-full left-full cursor-nwse-resize before:size-2 data-vertical:size-4',
        right: 'top-0 left-full cursor-ew-resize before:h-10 before:w-1 data-vertical:w-4',
      },
    },
  },
);

// A handle keeps its thickness on the screen, and it is as long as its edge.
const LENGTHS = {
  bottom: { width: 'calc(100% * var(--zoom))' },
  corner: {},
  right: { height: 'calc(100% * var(--zoom))' },
} as const satisfies Record<Edge, CSSProperties>;

interface Grip {
  readonly offset: number;
  readonly page: Dimensions;
  readonly x: number;
  readonly y: number;
}

// An edge that a person holds, and the size that the page has now.
export interface HeldEdge {
  readonly edge: Edge;
  // From the start of the edge to the pointer, in pixels of the canvas. Null for a key.
  readonly offset: number | null;
  readonly page: Dimensions;
}

interface ResizeHandleProps {
  readonly edge: Edge;
  readonly isHeld: boolean;
  // The corner has none and only the pointer uses it. The two edges do the same for the keyboard.
  readonly label: string | undefined;
  readonly onHold: (held: HeldEdge | null) => void;
  readonly onReset: () => void;
  readonly onResize: (page: Dimensions) => void;
  readonly page: Dimensions;
}

// One handle of a card. A drag or an arrow key changes the page at once, and `onResize` gets the size when the
// person lets go. A double click goes back to the configured size.
export function ResizeHandle(props: ResizeHandleProps): JSX.Element {
  const { edge, isHeld, label, onHold, onReset, onResize, page } = props;
  const { getZoom } = useReactFlow();
  const grip = useRef<Grip>(null);
  const side = edge === 'bottom' ? 'height' : 'width';
  const [smallest, largest] = PAGE_LIMITS[side];

  function startDrag({ button, clientX, clientY, currentTarget, pointerId }: PointerEvent): void {
    if (button === 0) {
      // The pages under the pointer would take its events.
      currentTarget.setPointerCapture(pointerId);

      const { left, top } = currentTarget.getBoundingClientRect();
      const offset = (edge === 'bottom' ? clientX - left : clientY - top) / getZoom();

      grip.current = { offset, page, x: clientX, y: clientY };
    }
  }

  function moveEdge({ clientX, clientY }: PointerEvent): void {
    if (grip.current === null) {
      return;
    }

    const zoom = getZoom();
    const { offset, page: start, x, y } = grip.current;

    const pulled = {
      height: edge === 'right' ? start.height : start.height + (clientY - y) / zoom,
      width: edge === 'bottom' ? start.width : start.width + (clientX - x) / zoom,
    };

    const dragged = clampPageSize(toSnappedSize(pulled, SNAP_DISTANCE / zoom));

    if (dragged.height !== page.height || dragged.width !== page.width) {
      onHold({ edge, offset, page: dragged });
    }
  }

  function release(): void {
    grip.current = null;

    if (isHeld) {
      onHold(null);
      onResize(page);
    }
  }

  function resizeByKey(event: KeyboardEvent): void {
    const [less, more] = side === 'width' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];

    const lengths = new Map<string, number>([
      [less, page[side] - KEY_STEP],
      [more, page[side] + KEY_STEP],
      ['End', largest],
      ['Home', smallest],
    ]);

    const length = lengths.get(event.key);

    if (length !== undefined) {
      event.preventDefault();
      onHold({ edge, offset: null, page: clampPageSize({ ...page, [side]: length }) });
    }
  }

  return (
    <Separator
      aria-hidden={label === undefined}
      aria-label={label}
      aria-valuemax={largest}
      aria-valuemin={smallest}
      aria-valuenow={page[side]}
      className={handleVariants({ edge })}
      orientation={side === 'width' ? 'vertical' : 'horizontal'}
      style={{ ...LENGTHS[edge], transform: 'scale(calc(1 / var(--zoom)))' }}
      tabIndex={label === undefined ? -1 : 0}
      onBlur={release}
      onKeyDown={resizeByKey}
      onKeyUp={release}
      onLostPointerCapture={release}
      onPointerDown={startDrag}
      onPointerMove={moveEdge}
      onDoubleClick={(event) => {
        // The canvas would fly to the card.
        event.stopPropagation();
        onReset();
      }}
    />
  );
}
