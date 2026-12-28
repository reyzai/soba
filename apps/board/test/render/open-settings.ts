import { screen, within } from '@testing-library/react';

import { user } from './commands.ts';

// Opens the settings with the gear, and then one of the panes.
export async function openSettings(
  pane?: 'Account' | 'Agents' | 'Board' | 'Shortcuts',
): Promise<HTMLElement> {
  const buttons = await screen.findAllByRole('button', { name: 'Settings' });
  // The folder of the test page has the same name, and it opens and closes.
  const gear = buttons.find((button) => !button.hasAttribute('aria-expanded'));

  await user.click(gear ?? document.body);

  const dialog = await screen.findByRole('dialog', { name: 'Settings' });

  if (pane !== undefined) {
    await user.click(within(dialog).getByRole('tab', { name: pane }));
  }

  return dialog;
}
