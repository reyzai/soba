import type { JSX } from 'react';

import { useBoard } from './board-context.ts';
import { SettingGroup } from './setting-group.tsx';
import { SettingSwitch } from './setting-switch.tsx';
import { changeSettings, useSettings } from './settings.ts';

// What the people of a board show to each other. The board of a computer has one person, and their comments.
export function RoomSettings(): JSX.Element {
  const { name: board } = useBoard();
  const areCommentsShown = useSettings((settings) => settings.areCommentsShown);
  const areCursorsShown = useSettings((settings) => settings.areCursorsShown);
  const isMyCursorShown = useSettings((settings) => settings.isMyCursorShown);

  return (
    <SettingGroup title={board === undefined ? 'Comments' : 'Team'}>
      {board !== undefined && (
        <>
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
        </>
      )}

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
