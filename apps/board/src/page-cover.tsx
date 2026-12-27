import type { Point, Size } from '@soba/bridge';
import type { JSX, KeyboardEvent, MouseEvent, RefObject, WheelEvent } from 'react';

import { useEffect, useRef, useState } from 'react';

import { CoverMark } from './cover-mark.tsx';
import { hasOpenPopover } from './open-popover.ts';
import { pageCoverVariants } from './page-cover-variants.ts';

// One press of an arrow key moves the mark this far on the screen. With Shift it moves further.
const STEP = 10;
const LONG_STEP = 50;

const DIRECTIONS = new Map<string, Point>([
  ['ArrowDown', { x: 0, y: 1 }],
  ['ArrowLeft', { x: -1, y: 0 }],
  ['ArrowRight', { x: 1, y: 0 }],
  ['ArrowUp', { x: 0, y: -1 }],
]);

interface PageCoverProps {
  // What Enter and a press do, as the mark says it.
  readonly action: 'comment' | 'edit';
  // The cover takes the focus, so the arrow keys work at once.
  readonly isTarget: boolean;
  readonly label: string;
  readonly onPlace: (point: Point, page: Size) => void;
  // Hears where the pointer or the mark is. Nothing once both left.
  readonly onPoint?: (point: Point | null) => void;
  // Undefined on the canvas, where the wheel moves the canvas.
  readonly onScroll: ((by: Point, point: Point) => void) | undefined;
  readonly ref: RefObject<HTMLButtonElement | null>;
}

// A page on the canvas has the scale of the zoom.
function readScale(cover: HTMLElement): number {
  return cover.getBoundingClientRect().width / cover.clientWidth;
}

// The point in the pixels of the page.
function toPagePoint({ clientX, clientY, currentTarget }: MouseEvent<HTMLElement>): Point {
  const { left, top } = currentTarget.getBoundingClientRect();
  const scale = readScale(currentTarget);

  return { x: (clientX - left) / scale, y: (clientY - top) / scale };
}

function clampCoordinate(value: number, length: number): number {
  return Math.min(Math.max(value, 0), length);
}

// Covers a page in the Comment and in the Text mode, so the page gets no press. The arrow keys move a mark,
// and Enter there does the same as a press.
export function PageCover(props: PageCoverProps): JSX.Element {
  const { action, isTarget, label, onPlace, onPoint, onScroll, ref } = props;
  const [mark, setMark] = useState<Point | null>(null);
  const isClosingPopover = useRef(false);

  useEffect(() => {
    if (isTarget) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [isTarget, ref]);

  function changeMark(point: Point | null): void {
    setMark(point);
    onPoint?.(point);
  }

  function moveMark(event: KeyboardEvent<HTMLElement>): void {
    const { currentTarget: cover, key, shiftKey } = event;
    const direction = DIRECTIONS.get(key);

    if (direction === undefined || mark === null) {
      return;
    }

    event.preventDefault();

    const step = (shiftKey ? LONG_STEP : STEP) / readScale(cover);

    changeMark({
      x: clampCoordinate(mark.x + direction.x * step, cover.clientWidth),
      y: clampCoordinate(mark.y + direction.y * step, cover.clientHeight),
    });
  }

  function place(event: MouseEvent<HTMLElement>): void {
    const { clientHeight: height, clientWidth: width } = event.currentTarget;
    const page = { height, width };

    // Enter gives a click with no press of the pointer.
    if (event.detail === 0) {
      onPlace(mark ?? { x: width / 2, y: height / 2 }, page);
    } else if (!isClosingPopover.current) {
      onPlace(toPagePoint(event), page);
    }
  }

  function sendScroll(event: WheelEvent<HTMLElement>): void {
    onScroll?.({ x: event.deltaX, y: event.deltaY }, toPagePoint(event));
  }

  return (
    <button
      aria-label={label}
      className={pageCoverVariants({ action })}
      onClick={place}
      onKeyDown={moveMark}
      onWheel={sendScroll}
      ref={ref}
      type="button"
      onBlur={() => {
        if (mark !== null) {
          changeMark(null);
        }
      }}
      onFocus={({ currentTarget }) => {
        const { clientHeight, clientWidth } = currentTarget;

        if (mark === null && currentTarget.matches(':focus-visible')) {
          changeMark({ x: clientWidth / 2, y: clientHeight / 2 });
        }
      }}
      onPointerDownCapture={() => {
        // The press that closes a popover does nothing else.
        isClosingPopover.current = hasOpenPopover();
      }}
      onPointerLeave={() => {
        onPoint?.(null);
      }}
      onPointerMove={(event) => {
        // The pointer needs no mark, and Space then moves the canvas again.
        event.currentTarget.blur();
        onPoint?.(toPagePoint(event));
      }}
    >
      {mark !== null && <CoverMark action={action} point={mark} />}
    </button>
  );
}
