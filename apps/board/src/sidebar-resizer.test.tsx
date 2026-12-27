import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';

import { user } from '#test/render/commands.ts';
import { renderBoard } from '#test/render/render-board.tsx';

async function findEdge(): Promise<HTMLElement> {
  return screen.findByRole('separator', { name: 'Width of the sidebar' });
}

async function focusEdge(): Promise<HTMLElement> {
  renderBoard();

  const edge = await findEdge();

  edge.focus();

  return edge;
}

async function waitForWidth(edge: HTMLElement, width: string): Promise<void> {
  await waitFor(() => {
    expect(edge.getAttribute('aria-valuenow')).toBe(width);
  });
}

function toPointerEvent(type: string, init: Partial<PointerEventInit>): PointerEvent {
  return new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, ...init });
}

// The browser can give the board several events before the board renders again.
function sendAtOnce(edge: HTMLElement, events: readonly PointerEvent[]): void {
  act(() => {
    for (const event of events) {
      edge.dispatchEvent(event);
    }
  });
}

beforeEach(() => {
  localStorage.clear();
});

it('moves the edge of the sidebar with the arrow keys', async () => {
  const edge = await focusEdge();

  await user.keyboard('{ArrowRight}{ArrowRight}');
  await waitForWidth(edge, '304');

  await user.keyboard('{ArrowLeft}');
  await waitForWidth(edge, '288');
});

it('goes to the narrowest and the widest sidebar with Home and End, and no further', async () => {
  const edge = await focusEdge();

  await user.keyboard('{Home}{ArrowLeft}');
  await waitForWidth(edge, '208');

  await user.keyboard('{End}{ArrowRight}');
  await waitForWidth(edge, '416');
});

it('gives the sidebar its first width back on a double click', async () => {
  const edge = await focusEdge();

  await user.keyboard('{End}');
  await waitForWidth(edge, '416');

  await user.dblClick(edge);
  await waitForWidth(edge, '272');
});

it('opens the sidebar with the width that the person chose last', async () => {
  const edge = await focusEdge();

  await user.keyboard('{ArrowRight}');
  await waitForWidth(edge, '288');

  cleanup();
  renderBoard();

  await waitForWidth(await findEdge(), '288');
});

it('opens with the first view when the saved one is broken', async () => {
  await focusEdge();
  await user.click(screen.getByRole('button', { name: 'Dark' }));

  cleanup();

  for (const name of Object.keys(localStorage)) {
    localStorage.setItem(name, '{');
  }

  renderBoard();

  const light = await screen.findByRole('button', { name: 'Light' });

  expect(light.getAttribute('aria-pressed')).toBe('true');
});

it('keeps the last width of a drag that ends before the board renders it', async () => {
  const edge = await focusEdge();

  sendAtOnce(edge, [toPointerEvent('pointerdown', { clientX: 272 })]);

  sendAtOnce(edge, [
    toPointerEvent('pointermove', { clientX: 312 }),
    toPointerEvent('lostpointercapture', {}),
  ]);

  await waitForWidth(edge, '312');

  cleanup();
  renderBoard();

  await waitForWidth(await findEdge(), '312');
});

it('moves the edge only with the pointer that pressed it', async () => {
  const edge = await focusEdge();

  sendAtOnce(edge, [toPointerEvent('pointerdown', { clientX: 272 })]);
  sendAtOnce(edge, [toPointerEvent('pointerdown', { clientX: 200, pointerId: 2 })]);
  sendAtOnce(edge, [toPointerEvent('pointermove', { clientX: 400, pointerId: 2 })]);
  sendAtOnce(edge, [toPointerEvent('lostpointercapture', { pointerId: 2 })]);
  await waitForWidth(edge, '272');

  sendAtOnce(edge, [toPointerEvent('pointermove', { clientX: 292 })]);
  await waitForWidth(edge, '292');
});

it.for(['Meta', 'Alt', 'Control'])('leaves an arrow key with %s to the browser', async (key) => {
  const edge = await focusEdge();

  await user.keyboard(`{${key}>}{ArrowRight}{/${key}}{ArrowLeft}`);

  await waitForWidth(edge, '256');
});
