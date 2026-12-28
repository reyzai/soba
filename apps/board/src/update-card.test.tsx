import { screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import { openThread, user } from '#test/render/commands.ts';
import {
  askToRestart,
  failRestart,
  refuseRestart,
  setReadyVersion,
  watchApp,
} from '#test/render/mac-app.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { toThread } from '#test/render/threads.ts';

const TOGGLE = 'Show or hide the sidebar';

function findCard(): HTMLElement {
  return screen.getByRole('region', { name: 'Update of Soba' });
}

function findRestart(): HTMLElement {
  return within(findCard()).getByRole('button', { name: 'Restart' });
}

it('offers the update that the app checked, and a newer one in its place', async () => {
  watchApp();
  await openBoard();

  expect(screen.queryByRole('region', { name: 'Update of Soba' })).toBeNull();

  await setReadyVersion('0.2.0');

  expect(within(findCard()).getByText('Soba 0.2.0 is ready')).toBeTruthy();

  await setReadyVersion('0.3.0');

  expect(within(findCard()).getByText('Soba 0.3.0 is ready')).toBeTruthy();

  expect(within(findCard()).getByRole('link', { name: 'What’s New' }).getAttribute('href')).toBe(
    'https://github.com/reyzai/soba/releases/tag/v0.3.0',
  );

  await setReadyVersion(null);

  expect(screen.queryByRole('region', { name: 'Update of Soba' })).toBeNull();
});

it('shows the update of an app that had it before the board opened', async () => {
  watchApp();
  await setReadyVersion('0.2.0');
  await openBoard();

  expect(within(findCard()).getByText('Soba 0.2.0 is ready')).toBeTruthy();
});

it.each([
  { goOn: refuseRestart, title: 'the app goes on' },
  { goOn: failRestart, title: 'the request does not reach the app' },
])('asks the app for one restart, and takes a new press when $title', async ({ goOn }) => {
  const calls = watchApp();

  await openBoard();
  await setReadyVersion('0.2.0');
  await user.click(findRestart());
  await user.click(findRestart());

  expect(findRestart().getAttribute('aria-busy')).toBe('true');

  expect(calls.filter(({ command }) => command === 'restart_to_update')).toStrictEqual([
    { command: 'restart_to_update' },
  ]);

  goOn();

  expect(findRestart().getAttribute('aria-busy')).toBeNull();

  await user.click(findRestart());

  expect(findRestart().getAttribute('aria-busy')).toBe('true');
});

it('tells the app of a comment that the person did not send', async () => {
  watchApp();
  await openBoard([toThread({ id: 92 })]);

  expect(askToRestart()).toBe(true);

  await user.type(await openThread('Wrong colour'), 'Not sent yet');

  expect(askToRestart()).toBe(false);
});

it('marks the button of a closed sidebar, which hides the update', async () => {
  watchApp();
  await openBoard();
  await setReadyVersion('0.2.0');
  await user.click(screen.getByRole('button', { name: TOGGLE }));

  const toggle = await screen.findByRole('button', { name: `${TOGGLE}. Soba 0.2.0 is ready` });

  await user.click(toggle);

  await waitFor(() => {
    expect(screen.getByRole('button', { name: TOGGLE })).toBeTruthy();
  });
});
