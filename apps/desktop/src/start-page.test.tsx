import { clearMocks } from '@tauri-apps/api/mocks';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import type { Invocation } from '#test/render/ipc.ts';

import { goOffline, installShell } from '#test/render/ipc.ts';

import type { OpenError, StartState } from './shell.gen.ts';

import { StartPage } from './start-page.tsx';

const TEAM = { address: 'https://design.example.com/', name: 'Team', startCommand: null };

const THIS_MAC = {
  address: 'http://localhost:6013/',
  name: 'This Mac',
  startCommand: 'bun run start',
};

const START: StartState = {
  address: null,
  appName: 'Soba',
  error: null,
  rowHeight: 60,
  servers: [TEAM, THIS_MAC],
};

// Answers the error at the first call, and opens the board at each later one.
function failOnce(error: OpenError): () => OpenError | null {
  const errors = [error];

  return function takeError() {
    return errors.pop() ?? null;
  };
}

function listOpened(invocations: readonly Invocation[]): readonly unknown[] {
  return invocations.filter(({ command }) => command === 'open_board').map(({ args }) => args);
}

afterEach(() => {
  cleanup();
  clearMocks();
  vi.restoreAllMocks();
});

it('lists each server with its state', async () => {
  installShell({
    check_server: (args) =>
      JSON.stringify(args).includes(TEAM.address) ? 'signedOut' : 'unreachable',
  });

  render(<StartPage start={START} />);

  expect(
    await screen.findByRole('button', { name: /Team.*design\.example\.com.*Signed out/u }),
  ).toBeDefined();

  expect(
    await screen.findByRole('button', { name: /This Mac.*localhost:6013.*Not running/u }),
  ).toBeDefined();
});

it('opens the last place of the picked server', async () => {
  const invocations = installShell();

  render(<StartPage start={START} />);
  await userEvent.click(screen.getByRole('button', { name: /This Mac/u }));

  expect(listOpened(invocations)).toStrictEqual([{ address: THIS_MAC.address, board: 'last' }]);
  expect(screen.getByRole('status').textContent).toContain('Opening This Mac');
});

it('opens the server of the last time with no press', () => {
  const invocations = installShell();

  render(<StartPage start={{ ...START, address: TEAM.address }} />);

  expect(listOpened(invocations)).toStrictEqual([{ address: TEAM.address, board: 'last' }]);
});

it('signs in through the browser and then opens the board', async () => {
  const invocations = installShell({ open_board: failOnce({ kind: 'signedOut' }) });

  render(<StartPage start={{ ...START, address: TEAM.address }} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Sign In' }));

  expect(await screen.findByText('Opening Team')).toBeDefined();
  expect(listOpened(invocations)).toHaveLength(2);
});

it('goes back to the sign-in when the person cancels it', async () => {
  const browser = Promise.withResolvers<OpenError>();

  const invocations = installShell({
    open_board: failOnce({ kind: 'signedOut' }),
    sign_in: async () => browser.promise,
  });

  render(<StartPage start={{ ...START, address: TEAM.address }} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Sign In' }));

  expect(screen.getByRole('heading', { name: 'Continue in your browser' })).toBeDefined();

  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  browser.resolve({ kind: 'signedOut' });

  expect(await screen.findByRole('button', { name: 'Sign In' })).toBeDefined();
  expect(invocations.map(({ command }) => command)).toContain('cancel_sign_in');
});

it('names an account with no access, and offers another sign-in', async () => {
  installShell({ open_board: failOnce({ kind: 'accountRefused' }) });
  render(<StartPage start={{ ...START, address: TEAM.address }} />);

  expect(await screen.findByRole('heading', { name: 'This account has no access' })).toBeDefined();

  await userEvent.click(screen.getByRole('button', { name: 'Sign In' }));

  expect(await screen.findByText('Opening Team')).toBeDefined();
});

it('opens the first board when the last one is deleted', async () => {
  const invocations = installShell({
    open_board: failOnce({ board: 'checkout', kind: 'boardDeleted' }),
  });

  render(<StartPage start={{ ...START, address: TEAM.address }} />);

  expect(await screen.findByRole('heading', { name: '“checkout” was deleted' })).toBeDefined();

  await userEvent.click(screen.getByRole('button', { name: 'Open First Board' }));

  expect(listOpened(invocations).at(-1)).toStrictEqual({ address: TEAM.address, board: 'first' });
});

it('tells how to start a server on this Mac, and tries again when the window gets the focus', async () => {
  const invocations = installShell({ open_board: failOnce({ kind: 'unreachable' }) });

  render(<StartPage start={{ ...START, address: THIS_MAC.address }} />);

  expect(await screen.findByText('bun run start')).toBeDefined();

  globalThis.dispatchEvent(new Event('focus'));

  expect(await screen.findByText('Opening This Mac')).toBeDefined();
  expect(listOpened(invocations)).toHaveLength(2);
});

it('says that the Mac is offline, and opens the board when the connection is back', async () => {
  const invocations = installShell({ open_board: failOnce({ kind: 'unreachable' }) });

  goOffline();
  render(<StartPage start={{ ...START, address: TEAM.address }} />);

  expect(await screen.findByRole('heading', { name: 'You are offline' })).toBeDefined();

  globalThis.dispatchEvent(new Event('online'));

  expect(await screen.findByText('Opening Team')).toBeDefined();
  expect(listOpened(invocations)).toHaveLength(2);
});

it('goes back to the servers from an error', async () => {
  installShell({ open_board: failOnce({ kind: 'failing', status: 502 }) });
  render(<StartPage start={{ ...START, address: TEAM.address }} />);

  expect(await screen.findByText(/HTTP status 502/u)).toBeDefined();

  await userEvent.click(screen.getByRole('button', { name: 'Show All Servers' }));

  expect(screen.getByRole('button', { name: /This Mac/u })).toBeDefined();
});
