import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';

import {
  allowBrowserScreen,
  readFullViewCard,
  setBrowserScreen,
} from '#test/render/browser-screen.ts';
import { user, waitForFocus } from '#test/render/commands.ts';
import { findCard, loadPages, renderBoard } from '#test/render/render-board.tsx';

async function openFullView(state: string): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: `Show ${state} in full view` }));

  const header = await screen.findByRole('region', { name: 'Full view' });

  await waitFor(() => {
    expect(readFullViewCard()).toBe(state);
  });

  return header;
}

async function waitForCanvas(): Promise<void> {
  await waitFor(() => {
    expect(readFullViewCard()).toBeUndefined();
  });
}

beforeEach(() => {
  allowBrowserScreen();
});

afterEach(() => {
  setBrowserScreen(null);
});

it('goes back to the same card with the button of the header', async () => {
  renderBoard();
  await loadPages();

  const header = await openFullView('Empty');

  await user.click(within(header).getByRole('button', { name: 'Exit full view' }));
  await waitForCanvas();

  expect(screen.queryByRole('region', { name: 'Full view' })).toBeNull();
  await waitForFocus(screen.getByRole('button', { name: 'Show Empty in full view' }));
});

it('goes back to the card of the key F, with Escape from the page', async () => {
  renderBoard();

  const { full } = await loadPages();

  await user.hover(findCard('Full'));
  await user.keyboard('f');

  await waitFor(() => {
    expect(readFullViewCard()).toBe('Full');
  });

  act(() => {
    full.frame.focus();
  });

  await full.send({ action: 'leave', type: 'action' });
  await waitForCanvas();
  await waitForFocus(within(findCard('Full')).getByRole('link', { name: 'Full' }));
});

it('changes the state with the buttons of the header, and goes back to the last one', async () => {
  renderBoard();
  await loadPages();

  const header = await openFullView('Full');
  const next = within(header).getByRole('button', { name: 'Next state' });

  await user.click(next);

  await waitFor(() => {
    expect(readFullViewCard()).toBe('Empty');
  });

  // The button keeps the focus, so the person can press it again.
  expect(document.activeElement).toBe(next);
  expect(within(header).getByRole('navigation').textContent).toContain('Empty');

  await user.click(within(header).getByRole('button', { name: 'Exit full view' }));
  await waitForCanvas();
  await waitForFocus(within(findCard('Empty')).getByRole('link', { name: 'Empty' }));
});

it('has no step before the first state and after the last one, and keeps the focus there', async () => {
  renderBoard();
  await loadPages();

  const header = await openFullView('Full');
  const previous = within(header).getByRole('button', { name: 'Previous state' });
  const next = within(header).getByRole('button', { name: 'Next state' });

  expect(previous.getAttribute('aria-disabled')).toBe('true');
  expect(next.getAttribute('aria-disabled')).not.toBe('true');

  await user.click(next);

  await waitFor(() => {
    expect(readFullViewCard()).toBe('Empty');
  });

  expect(previous.getAttribute('aria-disabled')).not.toBe('true');
  expect(next.getAttribute('aria-disabled')).toBe('true');
  expect(document.activeElement).toBe(next);
});

it('changes the theme of the page in the full view', async () => {
  renderBoard();
  await loadPages();

  const header = await openFullView('Full');

  await user.click(within(header).getByRole('button', { name: 'Dark' }));

  expect(readFullViewCard()).toBe('Full');
  expect(within(header).getByRole('button', { name: 'Dark', pressed: true })).toBeTruthy();
});

it('offers the sizes in the header, and no full height', async () => {
  renderBoard();
  await loadPages();

  const header = await openFullView('Full');

  expect(within(header).getByRole('button', { name: 'Tablet' })).toBeTruthy();
  expect(within(header).queryByRole('button', { name: 'Full height' })).toBeNull();
});

it('moves the focus to the open card when another card had it before', async () => {
  renderBoard();
  await loadPages();

  screen.getByRole('button', { name: 'Show Empty in full view' }).focus();
  await user.hover(findCard('Full'));
  await user.keyboard('f');

  await waitFor(() => {
    expect(readFullViewCard()).toBe('Full');
  });

  await user.keyboard('{Escape}');
  await waitForCanvas();
  await waitForFocus(within(findCard('Full')).getByRole('link', { name: 'Full' }));
});
