import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { user } from '#test/render/commands.ts';
import { renderBoard, SCREEN, toScreen, toStateId } from '#test/render/render-board.tsx';

const STATES = ['Full', 'Invalid', 'Empty', 'Loading'].map((name) => ({ hasPresses: false, name }));

function readCards(): readonly (string | undefined)[] {
  return [...document.querySelectorAll<HTMLElement>('[data-card-name]')].map(
    ({ dataset }) => dataset['cardName'],
  );
}

function openStates(...names: readonly string[]): void {
  location.hash = new URLSearchParams(names.map((name) => ['states', toStateId(name)])).toString();
}

async function findHeading(name: string): Promise<HTMLElement> {
  return screen.findByRole('heading', { level: 1, name });
}

describe('A link to several states', () => {
  it('shows these states alone, in the order of the link', async () => {
    openStates('Loading', 'Full');
    renderBoard({ states: STATES });
    await findHeading('Selected states');

    expect(readCards()).toStrictEqual([`${SCREEN} / Loading`, `${SCREEN} / Full`]);
  });

  it('leaves out a state that is gone', async () => {
    openStates('Gone', 'Full');
    renderBoard({ states: STATES });
    await findHeading('Selected states');

    expect(readCards()).toStrictEqual([`${SCREEN} / Full`]);
  });

  it('opens the board when every state is gone', async () => {
    openStates('Gone');
    renderBoard({ screens: [toScreen(0)] });

    expect(await findHeading('Members')).toBeTruthy();
  });

  it('stays while the person picks one of its states', async () => {
    openStates('Loading', 'Full');
    renderBoard({ states: STATES });

    const name = await screen.findByRole('heading', { level: 2, name: 'Full' });

    await user.click(within(name).getByRole('link'));

    expect(await findHeading('Selected states')).toBeTruthy();
    expect(readCards()).toHaveLength(2);
    expect(new URLSearchParams(location.hash.slice(1)).get('state')).toBe('Full');
  });
});
