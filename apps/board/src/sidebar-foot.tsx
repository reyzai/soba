import type { JSX } from 'react';

import { SidebarFooter } from '@soba/ui/components/ui/sidebar';
import { TabsList } from '@soba/ui/components/ui/tabs';

import { ChangesToggle } from './changes-toggle.tsx';
import { ListTab } from './list-tab.tsx';
import { SettingsButton } from './settings-button.tsx';

interface SidebarFootProps {
  readonly hasFlows: boolean;
  // Only a board on a server has an Inbox. A board with neither has one list, so it needs no tabs.
  readonly hasInbox: boolean;
  readonly isChangedOnly: boolean;
  // The filter takes pages and flows away, and no comment.
  readonly isInboxOpen: boolean;
  readonly unreadCount: number;
  readonly onChangedOnlyChange: (isChangedOnly: boolean) => void;
}

// One quiet row under the lists: the filter, the tabs of the lists, and the settings.
export function SidebarFoot(props: SidebarFootProps): JSX.Element {
  const { hasFlows, hasInbox, isChangedOnly, isInboxOpen, onChangedOnlyChange, unreadCount } =
    props;

  return (
    <SidebarFooter className="flex-row items-center gap-1 px-2.5 py-2">
      <div className="flex flex-1">
        {!isInboxOpen && <ChangesToggle isOn={isChangedOnly} onChange={onChangedOnlyChange} />}
      </div>

      {(hasFlows || hasInbox) && (
        <TabsList
          activateOnFocus
          aria-label="Lists of the sidebar"
          className="overflow-visible rounded-full bg-transparent p-0"
        >
          <ListTab label="Screens" symbol="macwindow" value="screens" />
          {hasFlows && <ListTab label="Flows" symbol="arrow.triangle.branch" value="flows" />}
          {hasInbox && <ListTab count={unreadCount} label="Inbox" symbol="tray" value="inbox" />}
        </TabsList>
      )}

      <div className="flex flex-1 justify-end">
        <SettingsButton />
      </div>
    </SidebarFooter>
  );
}
