import type { JSX } from 'react';

import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';
import { Slider } from '@soba/ui/components/ui/slider';
import { cn } from '@soba/ui/lib/utils';
import { useId } from 'react';

interface SettingSliderProps {
  // The colours of the track, because the slider shows what each place gives.
  readonly className: string;
  readonly description: string;
  readonly label: string;
  readonly max: number;
  readonly onChange: (value: number) => void;
  readonly unit: 'degree' | 'percent';
  readonly value: number;
}

export function SettingSlider(props: SettingSliderProps): JSX.Element {
  const { className, description, label, max, onChange, unit, value } = props;
  const labelId = useId();

  return (
    <Field className="gap-4" orientation="horizontal">
      <FieldContent>
        <FieldTitle id={labelId}>{label}</FieldTitle>
        <FieldDescription>{description}</FieldDescription>
      </FieldContent>

      <Slider
        aria-labelledby={labelId}
        className={cn(
          'w-44! shrink-0 self-center **:data-[slot=slider-range]:hidden **:data-[slot=slider-thumb]:size-4.5 **:data-[slot=slider-thumb]:border-transparent **:data-[slot=slider-thumb]:bg-white **:data-[slot=slider-thumb]:shadow-md **:data-[slot=slider-track]:h-2.5',
          className,
        )}
        format={{ style: 'unit', unit }}
        max={max}
        value={value}
        onValueChange={(picked) => {
          // One thumb gives one number.
          for (const number of [picked].flat()) {
            onChange(number);
          }
        }}
      />
    </Field>
  );
}
