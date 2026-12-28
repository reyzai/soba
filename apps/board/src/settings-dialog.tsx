import type { JSX } from 'react';

import { Dialog, DialogContent, DialogTitle } from '@soba/ui/components/ui/dialog';
import { useSidebar } from '@soba/ui/components/ui/sidebar';
import { Tabs, TabsContent, TabsList } from '@soba/ui/components/ui/tabs';

import { AccountPane } from './account-pane.tsx';
import { AgentsPane } from './agents-pane.tsx';
import { readServerCommand } from './agents.ts';
import { AppearancePane } from './appearance-pane.tsx';
import { BoardPane } from './board-pane.tsx';
import { closeDialog, showSettingsPane, useOpenDialog, useSettingsPane } from './open-dialog.ts';
import { SettingsTab } from './settings-tab.tsx';
import { ShortcutsPane } from './shortcuts-pane.tsx';

const PANES = [
  {
    hue: 150,
    label: 'Account',
    Pane: AccountPane,
    symbol: 'person.fill',
    value: 'account',
  },
  {
    hue: 305,
    label: 'Appearance',
    Pane: AppearancePane,
    symbol: 'circle.lefthalf.filled',
    value: 'appearance',
  },
  {
    hue: 255,
    label: 'Board',
    Pane: BoardPane,
    symbol: 'rectangle.3.group.fill',
    value: 'board',
  },
  {
    hue: 200,
    label: 'Agents',
    Pane: AgentsPane,
    symbol: 'terminal.fill',
    value: 'agents',
  },
  {
    hue: 12,
    label: 'Shortcuts',
    Pane: ShortcutsPane,
    symbol: 'keyboard.fill',
    value: 'shortcuts',
  },
] as const;

// A list of the panes, and the open one beside it. A narrow window shows the list above.
export function SettingsDialog(): JSX.Element {
  const isOpen = useOpenDialog() === 'settings';
  const pane = useSettingsPane();
  const { isMobile } = useSidebar();

  // Only the Mac app can ask the agents.
  const panes = PANES.filter(
    ({ value }) => value !== 'agents' || readServerCommand() !== undefined,
  );

  return (
    <Dialog open={isOpen} onOpenChange={closeDialog}>
      <DialogContent
        className="block h-130 max-h-11/12 overflow-hidden rounded-panel p-0 sm:max-w-2xl"
        closeLabel="Close"
      >
        <Tabs
          className="h-full gap-0 sm:flex-row"
          orientation={isMobile ? 'horizontal' : 'vertical'}
          value={pane}
          onValueChange={showSettingsPane}
        >
          <div className="flex shrink-0 flex-col gap-3 border-border bg-window p-3 max-sm:border-b sm:w-48 sm:border-r">
            <DialogTitle className="px-2 pt-1">Settings</DialogTitle>

            <TabsList className="w-full max-w-none items-stretch gap-0.5 bg-transparent p-0.5 sm:flex-col">
              {panes.map(({ hue, label, symbol, value }) => (
                <SettingsTab hue={hue} key={value} label={label} symbol={symbol} value={value} />
              ))}
            </TabsList>
          </div>

          {panes.map(({ Pane, value }) => (
            <TabsContent
              // The close button stands above the part that scrolls.
              className="flex min-h-0 flex-col gap-5 overflow-y-auto p-5 sm:mt-11 sm:pt-1"
              key={value}
              value={value}
            >
              <Pane />
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
