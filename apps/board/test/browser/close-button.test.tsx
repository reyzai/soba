import { expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { showDialog } from '#src/open-dialog.ts';

import { WIDE_WINDOW_PX } from './record-layout.ts';
import { renderBoard } from './render-board.tsx';

it('keeps the close button clear of the settings that scroll', async () => {
  await renderBoard(WIDE_WINDOW_PX);
  showDialog('settings');
  await page.getByRole('tab', { name: 'Shortcuts' }).click();

  // The pane of the tab before stays for a moment, while it fades out.
  const shortcuts = page.getByRole('tabpanel', { name: 'Shortcuts' });

  await expect.element(shortcuts).toBeVisible();

  const pane = shortcuts.element();
  const closeButton = page.getByRole('button', { name: 'Close' }).element();

  pane.scrollTop = pane.scrollHeight;

  expect(pane.scrollTop).toBeGreaterThan(0);

  expect(pane.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    closeButton.getBoundingClientRect().bottom,
  );
});
