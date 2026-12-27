import type { FoundText } from '@soba/bridge';
import type { JSX, RefObject } from 'react';

import { toPersonStyle } from './person-color.ts';
import { useRoom } from './room.ts';
import { findTextHolder } from './text-lock.ts';
import { textOutlineVariants } from './text-outline-variants.ts';

const LABEL_GAP_PX = 7;
const OFFSET_PX = 3;
const RADIUS_PX = 4;
const WIDTH_PX = 2;

// A size that stays the same on the screen at each zoom.
function toScreenSize(pixels: number): string {
  return `calc(${pixels}px / var(--zoom))`;
}

interface TextOutlineProps {
  readonly isOpen: boolean;
  readonly ref: RefObject<HTMLDivElement | null>;
  readonly text: FoundText;
}

// The line around the text under the pointer. It takes the colour of the person who edits the text now, and
// it keeps its width on the screen at each zoom.
export function TextOutline({ isOpen, ref, text }: TextOutlineProps): JSX.Element {
  const { height, width, x, y } = text.box;
  const holder = useRoom((state) => findTextHolder(state, text));

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-clip"
      style={holder === undefined ? undefined : toPersonStyle(holder.color)}
    >
      <div
        className={textOutlineVariants({ isHeld: holder !== undefined, isOpen })}
        ref={ref}
        style={{
          borderRadius: toScreenSize(RADIUS_PX),
          height,
          left: x,
          outlineOffset: toScreenSize(OFFSET_PX),
          outlineWidth: toScreenSize(WIDTH_PX),
          top: y,
          width,
        }}
      >
        {holder !== undefined && (
          <span
            className="absolute bottom-full left-0 w-max origin-bottom-left rounded-md bg-(--person-strong) px-1.5 py-0.5 text-xs font-medium text-white"
            style={{
              marginBottom: toScreenSize(LABEL_GAP_PX),
              transform: 'scale(calc(1 / var(--zoom)))',
            }}
          >
            {`${holder.name} is editing`}
          </span>
        )}
      </div>
    </div>
  );
}
