import type { ComponentProps, JSX } from 'react';

import { PopoverContent } from '@soba/ui/components/ui/popover';
import { cn } from '@soba/ui/lib/utils';

// Below, the toolbar has its room.
const CANVAS_PADDING = { bottom: 60, left: 5, right: 5, top: 5 } as const;

interface PagePopoverProps extends Pick<
  ComponentProps<typeof PopoverContent>,
  | 'anchor'
  | 'children'
  | 'className'
  | 'finalFocus'
  | 'initialFocus'
  | 'ref'
  | 'side'
  | 'sideOffset'
> {
  // The page fills the window, and the popover has the whole window too.
  readonly isFullView: boolean;
  readonly label: string;
}

function findCanvas(): Element | undefined {
  return document.querySelector('main') ?? undefined;
}

// What a person opens at a point of a page. It covers no sidebar, no list of the comments and no toolbar. Where
// no side of the point has room, it lies over the page.
export function PagePopover(props: PagePopoverProps): JSX.Element {
  const { anchor, children, className, finalFocus, initialFocus, isFullView, label } = props;
  const { ref, side, sideOffset } = props;

  return (
    <PopoverContent
      align="start"
      anchor={anchor}
      aria-label={label}
      className={cn('max-h-(--available-height)', className)}
      collisionBoundary={isFullView ? undefined : findCanvas()}
      collisionPadding={isFullView ? undefined : CANVAS_PADDING}
      finalFocus={finalFocus}
      initialFocus={initialFocus}
      ref={ref}
      side={side}
      sideOffset={sideOffset}
      sticky
    >
      {children}
    </PopoverContent>
  );
}
