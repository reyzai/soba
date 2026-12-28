import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { renderStates } from './render-board.tsx';

const WINDOW_PX = 1200;

// More than enough for the way from the smallest zoom to the largest one.
const PRESSES = 30;

it('keeps the focus on a zoom button that has nothing left to do', async () => {
  await renderStates(WINDOW_PX, ['Full'], (title) => `#screen=${encodeURIComponent(title)}`);

  const zoomIn = page.getByRole('button', { name: 'Zoom in' });

  await expect.element(zoomIn).toBeVisible();
  zoomIn.element().focus();
  await userEvent.keyboard('{Enter}'.repeat(PRESSES));

  await expect.element(zoomIn).toHaveAttribute('aria-disabled', 'true');
  await expect.element(zoomIn).toHaveFocus();
});
