import type { ComponentProps, ReactElement } from 'react';

import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

type PopoverContentProps = PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    | 'align'
    | 'alignOffset'
    | 'anchor'
    | 'collisionBoundary'
    | 'collisionPadding'
    | 'side'
    | 'sideOffset'
    | 'sticky'
  >;

// The arrow of a start or end aligned popover stays this far from the corner: the popover's padding.
const ARROW_PADDING_PX = 10;

// The arrow turns inside a square box, so it stays on the edge that faces the trigger. Base UI places the box along the edge, so it points at the trigger.
const popoverArrowVariants = cva([
  // The box hangs over the trigger's edge, so a press there passes through to the trigger.
  'pointer-events-none flex size-3.5 items-start justify-center',
  // The glyph covers the popover's ring by 1 px, so the ring opens under the tip.
  'data-[side=top]:top-full data-[side=top]:-mt-px',
  'data-[side=bottom]:bottom-full data-[side=bottom]:-mb-px data-[side=bottom]:rotate-180',
  'data-[side=inline-start]:left-full data-[side=inline-start]:-ml-px data-[side=inline-start]:-rotate-90',
  'data-[side=left]:left-full data-[side=left]:-ml-px data-[side=left]:-rotate-90',
  'data-[side=inline-end]:right-full data-[side=inline-end]:-mr-px data-[side=inline-end]:rotate-90',
  'data-[side=right]:right-full data-[side=right]:-mr-px data-[side=right]:rotate-90',
]);

export function Popover(props: PopoverPrimitive.Root.Props): ReactElement {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

export function PopoverTrigger(props: PopoverPrimitive.Trigger.Props): ReactElement {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

export function PopoverContent({
  align = 'center',
  alignOffset = 0,
  anchor,
  className,
  collisionBoundary,
  collisionPadding,
  side = 'bottom',
  sideOffset = 4,
  sticky,
  ...props
}: PopoverContentProps): ReactElement {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        arrowPadding={ARROW_PADDING_PX}
        className="isolate z-50"
        collisionBoundary={collisionBoundary}
        collisionPadding={collisionPadding}
        side={side}
        sideOffset={sideOffset}
        sticky={sticky}
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          {...props}
          className={cn(
            'z-50 flex w-72 origin-(--transform-origin) flex-col gap-2.5 rounded-lg bg-popover p-2.5 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden duration-100 motion-reduce:duration-0',
            'data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2',
            'data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
            'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            className,
          )}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

/*
 * A tip on the edge that faces the trigger, filled as the popover and bordered as its ring. Put it inside PopoverContent.
 */
export function PopoverArrow({ className, ...props }: PopoverPrimitive.Arrow.Props): ReactElement {
  return (
    <PopoverPrimitive.Arrow
      data-slot="popover-arrow"
      {...props}
      className={cn(popoverArrowVariants(), className)}
    >
      <svg aria-hidden height="7" viewBox="0 0 13 7" width="13">
        <path className="fill-popover" d="M0.35 0.29L6.35 6.29L12.35 0.29Z" />
        <path className="fill-none stroke-foreground/10" d="M0.35 0.29L6.35 6.29L12.35 0.29" />
      </svg>
    </PopoverPrimitive.Arrow>
  );
}

export function PopoverHeader({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="popover-header"
      {...props}
      className={cn('flex flex-col gap-0.5 text-sm', className)}
    />
  );
}

export function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props): ReactElement {
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      {...props}
      className={cn('font-medium', className)}
    />
  );
}

export function PopoverDescription({
  className,
  ...props
}: PopoverPrimitive.Description.Props): ReactElement {
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      {...props}
      className={cn('text-muted-foreground', className)}
    />
  );
}
