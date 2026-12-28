import { act, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { user } from '#test/render/commands.ts';
import { renderBoard } from '#test/render/render-board.tsx';

function findToolbar(): HTMLElement {
  return screen.getByRole('toolbar', { name: 'Canvas' });
}

function findButton(name: string): HTMLElement {
  return within(findToolbar()).getByRole('button', { name });
}

function focusButton(name: string): void {
  act(() => {
    findButton(name).focus();
  });
}

describe('The toolbar of the canvas', () => {
  beforeEach(async () => {
    renderBoard();
    await screen.findByRole('toolbar', { name: 'Canvas' });
  });

  it('is one stop of the Tab key', async () => {
    focusButton('Hand');
    await user.tab();

    expect(findToolbar().contains(document.activeElement)).toBe(false);
  });

  it('moves the focus over its groups with the arrow keys, and goes round at its end', async () => {
    focusButton('Interact');

    await user.keyboard('{ArrowRight>3/}');

    expect(document.activeElement).toBe(findButton('Zoom out'));

    await user.keyboard('{ArrowLeft>5/}');

    expect(document.activeElement).toBe(findButton('Search'));
  });
});
