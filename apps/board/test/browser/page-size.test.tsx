import { expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { toStateHref } from '#src/place.ts';

import { WIDE_WINDOW_PX } from './record-layout.ts';
import { renderStates } from './render-board.tsx';

const STATES = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const PICKED = 'Six';

function isInCanvas(state: string): boolean {
  const canvas = document.querySelector('.react-flow')?.getBoundingClientRect();
  const card = document.querySelector(`.react-flow__node[data-id="${state}"]`);
  const { bottom = 0, left = 0, right = 0, top = 0 } = card?.getBoundingClientRect() ?? {};

  return (
    canvas !== undefined &&
    card !== null &&
    left >= canvas.left &&
    right <= canvas.right &&
    top >= canvas.top &&
    bottom <= canvas.bottom
  );
}

async function waitForFrame(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<number>();

  requestAnimationFrame(resolve);
  await promise;
}

it.for([
  { from: 'desktop', to: 'Phone' },
  { from: 'phone', to: 'Desktop' },
])('keeps the picked state in view from $from to $to', async ({ from, to }) => {
  await renderStates(
    WIDE_WINDOW_PX,
    STATES,
    (title) => `${toStateHref(title, PICKED)}&size=${from}`,
  );

  await expect.poll(() => isInCanvas(PICKED)).toBe(true);

  const button = page.getByRole('button', { exact: true, name: to });

  await button.click();
  await expect.element(button).toHaveAttribute('aria-pressed', 'true');
  // The canvas moves after the render of the new sizes.
  await waitForFrame();
  await waitForFrame();

  expect(isInCanvas(PICKED)).toBe(true);
});
