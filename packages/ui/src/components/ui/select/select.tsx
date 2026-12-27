import type { VariantProps } from 'class-variance-authority';
import type { HTMLProps, ReactElement, ReactNode } from 'react';

import { Select as SelectPrimitive } from '@base-ui/react/select';

import { BoardIcon } from '#components/ui/board-icon';
import { cn } from '#lib/utils';

import { selectTriggerVariants } from './select-variants';

export type SelectTriggerProps = SelectPrimitive.Trigger.Props &
  VariantProps<typeof selectTriggerVariants>;
type SelectContentProps = SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    'align' | 'alignItemWithTrigger' | 'alignOffset' | 'side' | 'sideOffset'
  >;

const LIST_SUFFIX = '-list';

export const Select = SelectPrimitive.Root;

export function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props): ReactElement {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      {...props}
      className={cn('scroll-my-1 p-1', className)}
    />
  );
}

export function SelectValue({ className, ...props }: SelectPrimitive.Value.Props): ReactElement {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      {...props}
      className={cn('flex flex-1 text-left', className)}
    />
  );
}

// The element of `render`, such as the outline Button of a filter, draws its own look and icon.
export function SelectTrigger({
  children,
  className,
  render,
  size = 'default',
  ...props
}: SelectTriggerProps): ReactElement {
  const hasOwnLook = render !== undefined;

  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      {...props}
      className={hasOwnLook ? className : cn(selectTriggerVariants({ className, size }))}
      data-size={size}
      render={render}
    >
      {children}

      {!hasOwnLook && (
        <SelectPrimitive.Icon className="flex" data-slot="select-icon">
          <BoardIcon
            className="pointer-events-none size-4 text-muted-foreground"
            symbol="chevron.down"
          />
        </SelectPrimitive.Icon>
      )}
    </SelectPrimitive.Trigger>
  );
}

function ScrollArrow({
  edge,
  part: Part,
  slot,
  symbol,
}: {
  edge: string;
  part: typeof SelectPrimitive.ScrollDownArrow;
  slot: string;
  symbol: string;
}): ReactElement {
  return (
    <Part
      className={cn(
        'z-10 flex w-full cursor-default items-center justify-center bg-popover py-1',
        edge,
      )}
      data-slot={slot}
    >
      <BoardIcon className="size-4" symbol={symbol} />
    </Part>
  );
}

export function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props): ReactElement {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      {...props}
      className={cn('px-1.5 py-1 text-xs text-muted-foreground', className)}
    />
  );
}

export function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props): ReactElement {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      {...props}
      className={cn('pointer-events-none -mx-1 my-1 h-px bg-border', className)}
    />
  );
}

// Base UI names the list `${rootId}-list` and gives the trigger the bare `${rootId}`.
// The listbox itself stays unnamed, so point it at the trigger, which carries the name.
function toTriggerId(listId: string | undefined): string | undefined {
  if (listId === undefined || !listId.endsWith(LIST_SUFFIX)) {
    return undefined;
  }

  return listId.slice(0, -LIST_SUFFIX.length);
}

function renderLabelledList(
  props: HTMLProps<HTMLDivElement>,
  label: string | undefined,
): ReactElement {
  const labelledBy = label === undefined ? toTriggerId(props.id) : undefined;

  return <div {...props} aria-label={label} aria-labelledby={labelledBy} />;
}

function SelectScrollList({
  children,
  label,
}: {
  children: ReactNode;
  label: string | undefined;
}): ReactElement {
  return (
    <>
      <ScrollArrow
        edge="top-0"
        part={SelectPrimitive.ScrollUpArrow}
        slot="select-scroll-up-button"
        symbol="chevron.up"
      />

      <SelectPrimitive.List render={(props) => renderLabelledList(props, label)}>
        {children}
      </SelectPrimitive.List>

      <ScrollArrow
        edge="bottom-0"
        part={SelectPrimitive.ScrollDownArrow}
        slot="select-scroll-down-button"
        symbol="chevron.down"
      />
    </>
  );
}

export function SelectContent({
  align = 'center',
  alignItemWithTrigger = true,
  alignOffset = 0,
  'aria-label': label,
  children,
  className,
  side = 'bottom',
  sideOffset = 4,
  ...props
}: SelectContentProps): ReactElement {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        align={align}
        alignItemWithTrigger={alignItemWithTrigger}
        alignOffset={alignOffset}
        className="isolate z-50"
        side={side}
        sideOffset={sideOffset}
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          {...props}
          className={cn(
            'relative isolate z-50 max-h-(--available-height) max-w-(--available-width) min-w-(--anchor-width) origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 motion-reduce:duration-0',
            'data-[align-trigger=true]:animate-none data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
            'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            // A list under its trigger is as tall as the list of a combobox.
            {
              'max-h-[min(calc(--spacing(72)---spacing(9)),calc(var(--available-height)---spacing(9)))]':
                !alignItemWithTrigger,
            },
            className,
          )}
          data-align-trigger={alignItemWithTrigger}
        >
          <SelectScrollList label={label}>{children}</SelectScrollList>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({
  children,
  className,
  ...props
}: SelectPrimitive.Item.Props): ReactElement {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      {...props}
      className={cn(
        'relative flex w-full cursor-pointer items-center gap-2 rounded-md py-1 pr-8 pl-1.5 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:not-in-[svg]:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50',
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
    >
      <SelectPrimitive.ItemText className="flex flex-1 shrink-0 items-center gap-2 whitespace-nowrap">
        {children}
      </SelectPrimitive.ItemText>

      <SelectPrimitive.ItemIndicator className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
        <BoardIcon className="pointer-events-none size-4" symbol="checkmark" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}
