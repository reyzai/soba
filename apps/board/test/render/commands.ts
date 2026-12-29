import { screen, waitFor } from '@testing-library/react';
import userEvent, { PointerEventsCheckLevel } from '@testing-library/user-event';
import { expect } from 'vitest';

// The tier loads no stylesheet, so a class that takes the pointer again does nothing here.
export const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });

const PAGE_POINT = { x: 100, y: 50 };

// Presses a point of the page of a state in the Comment mode.
export async function pressPage(state: string, point = PAGE_POINT): Promise<void> {
  await user.pointer({
    coords: { clientX: point.x, clientY: point.y },
    keys: '[MouseLeft]',
    target: await screen.findByRole('button', { name: `Comment on ${state}` }),
  });
}

export async function openThread(text: string): Promise<HTMLElement> {
  await user.click(
    await screen.findByRole('button', { name: new RegExp(`^Comment by .*${text}`, 'u') }),
  );

  return screen.findByRole('textbox', { name: 'Reply' });
}

export async function openCommentList(): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: /^Comments/u }));

  return screen.findByRole('complementary', { name: 'Comments' });
}

export async function findNewCommentField(): Promise<HTMLElement> {
  return screen.findByRole('textbox', { name: 'Add a comment' });
}

export function readMode(): string | undefined {
  return document.querySelector<HTMLElement>('.react-flow')?.dataset['mode'];
}

export async function waitForFocus(element: HTMLElement): Promise<void> {
  await waitFor(() => {
    expect(document.activeElement).toBe(element);
  });
}
