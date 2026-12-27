import type { JSX } from 'react';

import { SettingGroup } from './setting-group.tsx';
import { SettingSwitch } from './setting-switch.tsx';
import { changeSettings, useSettings } from './settings.ts';

// What the people of a board on a server show to each other.
export function RoomSettings(): JSX.Element {
  const areCommentsShown = useSettings((settings) => settings.areCommentsShown);
  const areCursorsShown = useSettings((settings) => settings.areCursorsShown);
  const isMyCursorShown = useSettings((settings) => settings.isMyCursorShown);

  return (
    <SettingGroup title="Team">
      <SettingSwitch
        isOn={areCursorsShown}
        label="Show the cursors of others"
        onChange={(isOn) => {
          changeSettings({ areCursorsShown: isOn });
        }}
      />

      <SettingSwitch
        isOn={isMyCursorShown}
        label="Show my cursor to others"
        onChange={(isOn) => {
          changeSettings({ isMyCursorShown: isOn });
        }}
      />

      <SettingSwitch
        description="The Comment mode always shows them."
        isOn={areCommentsShown}
        label="Show comments on the pages"
        onChange={(isOn) => {
          changeSettings({ areCommentsShown: isOn });
        }}
      />
    </SettingGroup>
  );
}
