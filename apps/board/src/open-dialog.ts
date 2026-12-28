import { ExternalStore, useExternalStore } from './external-store.ts';

type DialogName = 'add-project' | 'search' | 'settings' | 'sign-out';

export type SettingsPane = 'account' | 'agents' | 'appearance' | 'board' | 'shortcuts';

// The menu of a person, the sidebar and the menu bar of the Mac app open the same dialogs.
const openDialog = new ExternalStore<DialogName | null>(null);

// The settings open at the pane that the person saw last.
const settingsPane = new ExternalStore<SettingsPane>('appearance');

export function showDialog(name: DialogName): void {
  openDialog.update(name);
}

export function showSettingsPane(pane: SettingsPane): void {
  settingsPane.update(pane);
  showDialog('settings');
}

export function closeDialog(): void {
  openDialog.update(null);
}

export function hasOpenDialog(): boolean {
  return openDialog.state !== null;
}

export function useOpenDialog(): DialogName | null {
  return useExternalStore(openDialog, (name) => name);
}

export function useSettingsPane(): SettingsPane {
  return useExternalStore(settingsPane, (pane) => pane);
}
