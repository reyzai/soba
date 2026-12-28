import type { JSX, KeyboardEvent, PointerEvent } from 'react';

import { Separator } from '@soba/ui/components/ui/separator';
import { useRef } from 'react';

import {
  clampSidebarWidth,
  DEFAULT_SIDEBAR_WIDTH_PX,
  MIN_SIDEBAR_WIDTH_PX,
} from './sidebar-width.ts';

const KEY_STEP_PX = 16;

interface Drag {
  readonly pointerId: number;
  // The space between the pointer and the edge, so the edge does not jump to the pointer.
  readonly pointerOffset: number;
}

interface SidebarResizerProps {
  readonly maxWidth: number;
  // Each width on the way of a drag. The sidebar takes the last one when the drag ends.
  readonly onDrag: (width: number) => void;
  readonly onDragEnd: () => void;
  readonly onResize: (width: number) => void;
  readonly width: number;
}

// The edge between the sidebar and the panel. It lies over both.
export function SidebarResizer(props: SidebarResizerProps): JSX.Element {
  const { maxWidth, onDrag, onDragEnd, onResize, width } = props;
  const drag = useRef<Drag>(null);

  function toAllowedWidth(wantedWidth: number): number {
    return Math.min(maxWidth, clampSidebarWidth(wantedWidth));
  }

  function startDrag({ button, clientX, currentTarget, pointerId }: PointerEvent): void {
    if (button !== 0 || drag.current !== null) {
      return;
    }

    // The pages under the pointer would take its events.
    currentTarget.setPointerCapture(pointerId);
    drag.current = { pointerId, pointerOffset: width - clientX };
  }

  function moveEdge({ clientX, pointerId }: PointerEvent): void {
    if (drag.current?.pointerId === pointerId) {
      onDrag(toAllowedWidth(clientX + drag.current.pointerOffset));
    }
  }

  function endDrag({ pointerId }: PointerEvent): void {
    if (drag.current?.pointerId === pointerId) {
      drag.current = null;
      onDragEnd();
    }
  }

  function resizeByKey(event: KeyboardEvent): void {
    const widths = new Map([
      ['ArrowLeft', width - KEY_STEP_PX],
      ['ArrowRight', width + KEY_STEP_PX],
      ['End', maxWidth],
      ['Home', MIN_SIDEBAR_WIDTH_PX],
    ]);

    const nextWidth = widths.get(event.key);
    // The browser goes back with one of these, and VoiceOver reads on.
    const hasModifier = event.altKey || event.ctrlKey || event.metaKey;

    if (nextWidth !== undefined && !hasModifier) {
      event.preventDefault();
      onResize(toAllowedWidth(nextWidth));
    }
  }

  return (
    <Separator
      aria-label="Width of the sidebar"
      aria-valuemax={maxWidth}
      aria-valuemin={MIN_SIDEBAR_WIDTH_PX}
      aria-valuenow={width}
      className="fixed inset-y-0 left-0 z-sidebar-edge -ml-1 hidden translate-x-(--sidebar-width) cursor-col-resize touch-none bg-transparent bg-clip-content px-0.75 py-4 focus-visible:bg-ring focus-visible:outline-hidden md:block data-vertical:w-2"
      orientation="vertical"
      tabIndex={0}
      onDoubleClick={() => {
        onResize(DEFAULT_SIDEBAR_WIDTH_PX);
      }}
      onKeyDown={resizeByKey}
      onLostPointerCapture={endDrag}
      onMouseDown={(event) => {
        // The drag would select the text of the page.
        event.preventDefault();
      }}
      onPointerDown={startDrag}
      onPointerMove={moveEdge}
    />
  );
}
