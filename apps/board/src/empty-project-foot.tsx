import type { JSX } from 'react';

import { SidebarFooter } from '@soba/ui/components/ui/sidebar';

import { SettingsButton } from './settings-button.tsx';
import { UpdateCard } from './update-card.tsx';

export function EmptyProjectFoot(): JSX.Element {
  return (
    <div className="mt-auto flex flex-col">
      <UpdateCard />

      <SidebarFooter className="flex-row justify-end px-2.5 py-2">
        <SettingsButton />
      </SidebarFooter>
    </div>
  );
}
