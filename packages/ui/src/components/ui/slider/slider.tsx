import type { ReactElement } from 'react';

import { Slider as SliderPrimitive } from '@base-ui/react/slider';

import { cn } from '#lib/utils';

// The thumb inputs take their accessible name from the label that the root points at.
type SliderProps = SliderPrimitive.Root.Props & { readonly 'aria-labelledby': string };

export function Slider({
  className,
  defaultValue,
  max = 100,
  min = 0,
  value,
  ...props
}: SliderProps): ReactElement {
  // A single value takes one thumb, an array one thumb per entry, and no value a two-thumb range.
  const thumbKeys = [value ?? defaultValue ?? [min, max]]
    .flat()
    .map((_thumbValue, position) => `thumb-${String(position)}`);

  return (
    <SliderPrimitive.Root
      className={cn('data-horizontal:w-full data-vertical:h-full', className)}
      data-slot="slider"
      defaultValue={defaultValue}
      max={max}
      min={min}
      thumbAlignment="edge"
      value={value}
      {...props}
    >
      <SliderPrimitive.Control className="relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col">
        <SliderPrimitive.Track
          className="relative grow overflow-hidden rounded-full bg-muted select-none data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
          data-slot="slider-track"
        >
          <SliderPrimitive.Indicator
            className="bg-primary select-none data-horizontal:h-full data-vertical:w-full"
            data-slot="slider-range"
          />
        </SliderPrimitive.Track>

        {thumbKeys.map((thumbKey, position) => (
          <SliderPrimitive.Thumb
            className="relative block size-3 shrink-0 rounded-full border border-ring bg-card ring-ring/50 transition-shadow select-none after:absolute after:-inset-2 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3 disabled:pointer-events-none disabled:opacity-50"
            data-slot="slider-thumb"
            index={position}
            key={thumbKey}
          />
        ))}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}
