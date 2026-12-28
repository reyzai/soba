import type { JSX } from 'react';

import { SidebarFooter } from '@soba/ui/components/ui/sidebar';
import { TabsList } from '@soba/ui/components/ui/tabs';

import { ChangesToggle } from './changes-toggle.tsx';
import { ListTab } from './list-tab.tsx';
import { SettingsButton } from './settings-button.tsx';

interface SidebarFootProps {
  // A board without flows has one list, so it needs no tabs.
  readonly hasFlows: boolean;
  readonly isChangedOnly: boolean;
  readonly onChangedOnlyChange: (isChangedOnly: boolean) => void;
}

// One quiet row under the lists: the filter, the tabs of the lists, and the settings.
export function SidebarFoot(props: SidebarFootProps): JSX.Element {
  const { hasFlows, isChangedOnly, onChangedOnlyChange } = props;

  return (
    <SidebarFooter className="flex-row items-center gap-1 px-2.5 py-2">
      <div className="flex flex-1">
        <ChangesToggle isOn={isChangedOnly} onChange={onChangedOnlyChange} />
      </div>

      {hasFlows && (
        <TabsList
          activateOnFocus
          aria-label="Lists of the sidebar"
          className="overflow-visible rounded-full bg-transparent p-0"
        >
          <ListTab label="Screens" symbol="macwindow" value="screens" />
          <ListTab label="Flows" symbol="arrow.triangle.branch" value="flows" />
        </TabsList>
      )}

      <div className="flex flex-1 justify-end">
        <SettingsButton />
      </div>
    </SidebarFooter>
  );
}
