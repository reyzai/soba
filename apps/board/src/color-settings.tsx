import type { JSX } from 'react';

import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@soba/ui/components/ui/radio-group';
import { useId } from 'react';

import { APP_COLORS } from './app-colors.ts';
import { SettingGroup } from './setting-group.tsx';
import { SettingSlider } from './setting-slider.tsx';
import { changeSettings, MAX_HUE, MAX_TINT_PERCENT, useSettings } from './settings.ts';

declare module 'react' {
  interface CSSProperties {
    '--hue'?: number;
    '--swatch-chroma'?: number;
  }
}

// The colour of the window around the pages. Each change shows at once.
export function ColorSettings(): JSX.Element {
  const hue = useSettings((settings) => settings.hue);
  const tintPercent = useSettings((settings) => settings.tintPercent);
  const labelId = useId();
  const colorName = APP_COLORS.find((color) => color.hue === hue)?.label ?? 'Custom';

  return (
    <SettingGroup title="Color">
      <Field className="gap-4" orientation="horizontal">
        <FieldContent>
          <FieldTitle id={labelId}>App color</FieldTitle>
          <FieldDescription>{colorName}</FieldDescription>
        </FieldContent>

        <RadioGroup
          aria-labelledby={labelId}
          className="flex w-auto gap-2 self-center"
          value={colorName}
          onValueChange={(picked) => {
            changeSettings({ hue: APP_COLORS.find(({ label }) => label === picked)?.hue ?? null });
          }}
        >
          {APP_COLORS.map((color) => (
            <RadioGroupItem
              aria-label={color.label}
              className="size-5 border-transparent bg-swatch after:-inset-1 dark:bg-swatch data-checked:border-transparent data-checked:bg-swatch dark:data-checked:bg-swatch"
              key={color.label}
              style={color.hue === null ? { '--swatch-chroma': 0 } : { '--hue': color.hue }}
              value={color.label}
            />
          ))}
        </RadioGroup>
      </Field>

      {hue !== null && (
        <>
          <SettingSlider
            className="**:data-[slot=slider-track]:bg-hue-scale"
            description="Fine-tune the color."
            label="Hue"
            max={MAX_HUE}
            unit="degree"
            value={hue}
            onChange={(picked) => {
              changeSettings({ hue: picked });
            }}
          />

          <SettingSlider
            className="**:data-[slot=slider-track]:bg-tint-scale"
            description="How much it colors the window."
            label="Tint"
            max={MAX_TINT_PERCENT}
            unit="percent"
            value={tintPercent}
            onChange={(picked) => {
              changeSettings({ tintPercent: picked });
            }}
          />
        </>
      )}
    </SettingGroup>
  );
}
