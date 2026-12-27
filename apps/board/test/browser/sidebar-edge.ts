import { page, userEvent } from 'vitest/browser';

export const EDGE = page.getByRole('separator', { name: 'Width of the sidebar' });

export const WIDEST_SIDEBAR_PX = 416;

// Presses the edge and moves it to the right. The button stays down. The pointer presses a little beside
// the middle of the edge, and the edge keeps that space to the pointer.
export async function moveEdge(distancePx: number): Promise<void> {
  const { left, right } = EDGE.element().getBoundingClientRect();
  const start = { x: (left + right) / 2 - 2, y: 300 };

  await userEvent.pointer([
    { coords: start, keys: '[MouseLeft>]' },
    { coords: { ...start, x: start.x + distancePx } },
  ]);
}

export async function releaseEdge(): Promise<void> {
  await userEvent.pointer('[/MouseLeft]');
}

export async function pressKeyOnEdge(key: string): Promise<void> {
  const edge = EDGE.element();

  if (edge instanceof HTMLElement) {
    edge.focus();
  }

  await userEvent.keyboard(key);
}
