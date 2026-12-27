import type { JSX } from 'react';

import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';

import type { Appearance } from './settings.ts';

import { changeAppAppearance, useAppAppearance } from './app-appearance.ts';
import { ColorSettings } from './color-settings.tsx';
import { isDesktopApp } from './is-desktop-app.ts';
import { SettingGroup } from './setting-group.tsx';
import { APPEARANCES, changeSettings, useSettings } from './settings.ts';
import { ViewToggle } from './view-toggle.tsx';

// A browser keeps its choice in the settings of the board, and the Mac app keeps its own.
function changeAppearance(appearance: Appearance): void {
  if (isDesktopApp()) {
    changeAppAppearance(appearance);
  } else {
    changeSettings({ appearance });
  }
}

export function AppearancePane(): JSX.Element {
  const browserAppearance = useSettings((settings) => settings.appearance);
  const appAppearance = useAppAppearance();

  return (
    <>
      <SettingGroup title="Theme">
        <Field orientation="horizontal">
          <FieldContent>
            <FieldTitle>Appearance</FieldTitle>
            <FieldDescription>Pages follow it until you choose a theme for them.</FieldDescription>
          </FieldContent>

          <ViewToggle
            items={APPEARANCES}
            label="Appearance"
            value={isDesktopApp() ? appAppearance : browserAppearance}
            onValueChange={changeAppearance}
          />
        </Field>
      </SettingGroup>

      <ColorSettings />
    </>
  );
}
