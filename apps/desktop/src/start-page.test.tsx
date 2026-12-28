import { clearMocks } from '@tauri-apps/api/mocks';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import type { Invocation } from '#test/render/ipc.ts';

import { goOffline, installShell } from '#test/render/ipc.ts';

import type { AddressCheck, OpenError, StartState } from './shell.gen.ts';

import { StartPage } from './start-page.tsx';

const TEAM = {
  address: 'https://design.example.com/',
  defaultName: 'Team',
  name: 'Team',
  startCommand: null,
};

const THIS_MAC = {
  address: 'http://localhost:6013/',
  defaultName: 'This Mac',
  name: 'This Mac',
  startCommand: 'bun run start',
};

const START: StartState = {
  address: null,
  appName: 'Soba',
  error: null,
  invitation: null,
  isAdding: false,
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

function listCalls(invocations: readonly Invocation[], name: string): readonly unknown[] {
  return invocations.filter(({ command }) => command === name).map(({ args }) => args);
}

function listOpened(invocations: readonly Invocation[]): readonly unknown[] {
  return listCalls(invocations, 'open_board');
}

async function chooseFromMenu(name: string, item: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: `More for ${name}` }));
  await userEvent.click(await screen.findByRole('menuitem', { name: item }));
}

async function writeAddress(address: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'Add Server…' }));
  await userEvent.type(screen.getByRole('textbox', { name: 'Address' }), address);
  await userEvent.keyboard('{Enter}');
}

async function signInToTeam(): Promise<void> {
  render(<StartPage start={{ ...START, address: TEAM.address }} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Sign In' }));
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

it('shows the host once when the server has no name yet', () => {
  installShell();
  render(<StartPage start={{ ...START, servers: [{ ...TEAM, name: 'design.example.com' }] }} />);

  expect(screen.getAllByText('design.example.com')).toHaveLength(1);
});

it('shows the end of a host that is too long for its row', () => {
  const host = 'design.example.com.boards-of-the-design-team.sign-in.example.com';

  installShell();

  render(
    <StartPage
      start={{ ...START, servers: [{ ...TEAM, address: `https://${host}/`, name: host }] }}
    />,
  );

  expect(screen.getByText('…design-team.sign-in.example.com')).toBeDefined();
});

it('opens the last place of the picked server', async () => {
  const invocations = installShell();

  render(<StartPage start={START} />);
  await userEvent.click(screen.getByRole('button', { name: /^This Mac/u }));

  expect(listOpened(invocations)).toStrictEqual([{ address: THIS_MAC.address, board: 'last' }]);
  expect(screen.getByRole('status').textContent).toContain('Opening This Mac');
});

it('opens the server of the last time with no press', () => {
  const invocations = installShell();

  render(<StartPage start={{ ...START, address: TEAM.address }} />);

  expect(listOpened(invocations)).toStrictEqual([{ address: TEAM.address, board: 'last' }]);
});

it('signs in through the browser and then opens the board', async () => {
  const invocations = installShell({
    get_start: () => START,
    open_board: failOnce({ kind: 'signedOut' }),
  });

  await signInToTeam();

  expect(await screen.findByText('Opening Team')).toBeDefined();
  expect(listOpened(invocations)).toHaveLength(2);
});

it('goes back to the sign-in when the person cancels it', async () => {
  const browser = Promise.withResolvers<OpenError>();

  const invocations = installShell({
    get_start: () => START,
    open_board: failOnce({ kind: 'signedOut' }),
    sign_in: async () => browser.promise,
  });

  await signInToTeam();

  expect(screen.getByRole('heading', { name: 'Continue in your browser' })).toBeDefined();

  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  browser.resolve({ kind: 'signedOut' });

  expect(await screen.findByRole('button', { name: 'Sign In' })).toBeDefined();
  expect(invocations.map(({ command }) => command)).toContain('cancel_sign_in');
});

it('names an account with no access, and offers another sign-in', async () => {
  installShell({ get_start: () => START, open_board: failOnce({ kind: 'accountRefused' }) });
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
  installShell({
    get_start: () => START,
    open_board: failOnce({ kind: 'failing', status: 502 }),
  });

  render(<StartPage start={{ ...START, address: TEAM.address }} />);

  expect(await screen.findByText(/HTTP status 502/u)).toBeDefined();

  await userEvent.click(screen.getByRole('button', { name: 'Show All Servers' }));

  expect(screen.getByRole('button', { name: /^This Mac/u })).toBeDefined();
});

it('lists the new name of a server whose board did not open', async () => {
  installShell({
    get_start: () => ({ ...START, servers: [{ ...TEAM, name: 'Acme' }, THIS_MAC] }),
    open_board: failOnce({ board: 'checkout', kind: 'boardDeleted' }),
  });

  render(<StartPage start={{ ...START, address: TEAM.address }} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Show All Servers' }));

  expect(await screen.findByRole('button', { name: /^Acme/u })).toBeDefined();
});

it('adds a server only after the person sees its team, and then signs in', async () => {
  const invocations = installShell({
    add_server: () => true,
    check_address: () => ({
      address: TEAM.address,
      kind: 'new',
      teamHost: 'acme.cloudflareaccess.com',
    }),
    get_start: () => ({ servers: [TEAM, THIS_MAC] }),
  });

  render(<StartPage start={{ ...START, servers: [THIS_MAC] }} />);

  expect(
    screen.getByText('Add the server of your team, or open a board on this Mac.'),
  ).toBeDefined();

  await writeAddress('design.example.com');

  expect(await screen.findByText(/acme\.cloudflareaccess\.com/u)).toBeDefined();

  expect(listCalls(invocations, 'check_address')).toStrictEqual([
    { address: 'design.example.com' },
  ]);

  expect(listCalls(invocations, 'add_server')).toStrictEqual([]);

  await userEvent.click(screen.getByRole('button', { name: 'Add' }));

  expect(await screen.findByText('Opening Team')).toBeDefined();
  expect(listCalls(invocations, 'add_server')).toStrictEqual([{ address: TEAM.address }]);
  expect(listCalls(invocations, 'sign_in')).toStrictEqual([{ address: TEAM.address }]);
});

it('says that the app could not save the new server, and adds it at the next press', async () => {
  let presses = 0;

  const invocations = installShell({
    add_server: () => {
      presses += 1;

      return presses > 1;
    },
    check_address: () => ({
      address: TEAM.address,
      kind: 'new',
      teamHost: 'acme.cloudflareaccess.com',
    }),
    get_start: () => START,
  });

  render(<StartPage start={{ ...START, servers: [THIS_MAC] }} />);
  await writeAddress('design.example.com');
  await userEvent.click(await screen.findByRole('button', { name: 'Add' }));

  expect(await screen.findByText(/could not save the server/u)).toBeDefined();
  expect(listCalls(invocations, 'sign_in')).toStrictEqual([]);

  await userEvent.click(screen.getByRole('button', { name: 'Add' }));

  expect(await screen.findByText('Opening Team')).toBeDefined();
});

it.for([
  [{ kind: 'invalidAddress' }, 'Write the address like design.example.com.'],
  [{ kind: 'invalidSignIn' }, 'The sign-in of this server is not valid.'],
  [{ kind: 'notProtected' }, 'This address is not protected by Cloudflare Access.'],
  [{ address: TEAM.address, kind: 'unreachable' }, 'design.example.com does not answer.'],
] as const satisfies readonly (readonly [AddressCheck, string])[])(
  'says what is wrong under the address: %s',
  async ([check, text]) => {
    installShell({ check_address: () => check });
    render(<StartPage start={START} />);
    await writeAddress('design.example.com');

    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Address' });

    expect(await screen.findByText(text)).toBeDefined();
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(field.value).toBe('design.example.com');
  },
);

it('opens a server that is there already', async () => {
  const invocations = installShell({
    check_address: () => ({ address: TEAM.address, kind: 'known' }),
  });

  render(<StartPage start={START} />);
  await writeAddress('design.example.com');

  expect(await screen.findByText('Opening Team')).toBeDefined();
  expect(listCalls(invocations, 'add_server')).toStrictEqual([]);
});

it('fills in the address of an invitation, and asks the server only after a press', async () => {
  const invocations = installShell({
    check_address: () => ({
      address: 'https://design.acme.com/',
      kind: 'new',
      teamHost: 'acme.cloudflareaccess.com',
    }),
  });

  render(<StartPage start={{ ...START, invitation: 'https://design.acme.com/' }} />);

  expect(screen.getByRole('heading', { name: 'Add Server' })).toBeDefined();
  expect(screen.getByDisplayValue('design.acme.com')).toBeDefined();
  expect(screen.getByText(/came with a link/u)).toBeDefined();
  expect(invocations).toStrictEqual([]);

  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

  expect(await screen.findByText(/acme\.cloudflareaccess\.com/u)).toBeDefined();
  expect(listCalls(invocations, 'add_server')).toStrictEqual([]);
});

it('starts with the empty form of a new server, and goes back to the list', async () => {
  installShell();
  render(<StartPage start={{ ...START, isAdding: true }} />);

  expect(screen.getByRole('heading', { name: 'Add Server' })).toBeDefined();
  expect(screen.getByRole('textbox')).toHaveProperty('value', '');
  expect(document.activeElement).toBe(screen.getByRole('textbox'));

  await userEvent.keyboard('{Escape}');

  expect(screen.getByRole('button', { name: /^Team/u })).toBeDefined();
});

it('copies the link that invites others to a server', async () => {
  const invocations = installShell();

  render(<StartPage start={START} />);
  await chooseFromMenu('Team', 'Copy Invitation Link');

  expect(listCalls(invocations, 'copy_invitation_link')).toStrictEqual([{ address: TEAM.address }]);
});

it('goes back to the address when the website is not Soba', async () => {
  installShell({
    get_start: () => ({ servers: [THIS_MAC] }),
    open_board: failOnce({ kind: 'signedOut' }),
    sign_in: () => ({ kind: 'notSoba' }),
  });

  await signInToTeam();

  expect(await screen.findByText('This is not a Soba server.')).toBeDefined();
  expect(screen.getByDisplayValue('design.example.com')).toBeDefined();

  await userEvent.keyboard('{Escape}');

  expect(screen.queryByRole('button', { name: /^Team/u })).toBeNull();
});

it('asks before it removes a server, such as one that has another team now', async () => {
  const invocations = installShell({
    get_start: () => ({ servers: [THIS_MAC] }),
    open_board: failOnce({ kind: 'teamChanged', teamHost: 'other.cloudflareaccess.com' }),
    remove_server: () => true,
  });

  render(<StartPage start={{ ...START, address: TEAM.address }} />);

  expect(await screen.findByText(/other\.cloudflareaccess\.com/u)).toBeDefined();

  await userEvent.click(screen.getByRole('button', { name: 'Remove…' }));

  expect(screen.getByRole('heading', { name: 'Remove Team from this Mac?' })).toBeDefined();
  expect(listCalls(invocations, 'remove_server')).toStrictEqual([]);

  await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

  await vi.waitFor(() => {
    expect(screen.queryByRole('button', { name: /^Team/u })).toBeNull();
  });

  expect(listCalls(invocations, 'remove_server')).toStrictEqual([{ address: TEAM.address }]);
});

it('gives a server another name on this Mac', async () => {
  const invocations = installShell({
    get_start: () => ({ servers: [{ ...TEAM, name: 'Our design' }, THIS_MAC] }),
    rename_server: () => true,
  });

  render(<StartPage start={START} />);
  await chooseFromMenu('Team', 'Rename…');
  // The form selects the old name, so the new one takes its place.
  await userEvent.keyboard('Our design{Enter}');

  expect(await screen.findByRole('button', { name: /^Our design/u })).toBeDefined();

  expect(listCalls(invocations, 'rename_server')).toStrictEqual([
    { address: TEAM.address, name: 'Our design' },
  ]);
});

it('says that the app could not save the new name, and keeps it in the form', async () => {
  installShell({ get_start: () => START, rename_server: () => false });
  render(<StartPage start={START} />);
  await chooseFromMenu('Team', 'Rename…');
  await userEvent.keyboard('Our design{Enter}');

  expect(await screen.findByText(/could not save the name/u)).toBeDefined();
  expect(screen.getByDisplayValue('Our design')).toBeDefined();
});

it('says that the app could not remove the server, and asks again', async () => {
  installShell({ get_start: () => START, remove_server: () => false });
  render(<StartPage start={START} />);
  await chooseFromMenu('Team', 'Remove…');
  await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

  const fault = await screen.findByRole('alert');

  expect(fault.textContent).toContain('could not remove the server');
  expect(screen.getByRole('button', { name: 'Remove' })).toBeDefined();
});

it('moves a server from its menu', async () => {
  const invocations = installShell({ get_start: () => ({ servers: [THIS_MAC, TEAM] }) });

  render(<StartPage start={START} />);
  await chooseFromMenu('Team', 'Move Down');

  await vi.waitFor(() => {
    expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('This Mac');
  });

  expect(listCalls(invocations, 'move_server')).toStrictEqual([
    { address: TEAM.address, place: 1 },
  ]);
});

it('moves a server with a drag, and takes the drop at any place of the row', async () => {
  const invocations = installShell({ get_start: () => ({ servers: [THIS_MAC, TEAM] }) });

  render(<StartPage start={START} />);

  fireEvent.dragStart(screen.getByRole('button', { name: /^This Mac/u }), {
    dataTransfer: new DataTransfer(),
  });

  // `false` is the answer of an element that takes the drop.
  expect(fireEvent.dragEnter(screen.getByRole('button', { name: 'More for Team' }))).toBe(false);
  expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('This Mac');
  expect(listCalls(invocations, 'move_server')).toStrictEqual([]);

  const end = screen.getByRole('button', { name: 'More for This Mac' });

  expect(fireEvent.dragOver(end)).toBe(false);

  fireEvent.drop(end);

  await vi.waitFor(() => {
    expect(listCalls(invocations, 'move_server')).toStrictEqual([
      { address: THIS_MAC.address, place: 0 },
    ]);
  });
});

it('keeps the order when a drag ends outside the list', () => {
  const invocations = installShell();

  render(<StartPage start={START} />);

  const row = screen.getByRole('button', { name: /^This Mac/u });

  fireEvent.dragStart(row, { dataTransfer: new DataTransfer() });
  fireEvent.dragEnter(screen.getByRole('button', { name: /^Team/u }));
  fireEvent.dragEnd(row);

  expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('Team');
  expect(listCalls(invocations, 'move_server')).toStrictEqual([]);
});

it('offers no other name, no invitation and no removal for the board of this Mac', async () => {
  installShell();
  render(<StartPage start={START} />);
  fireEvent.contextMenu(screen.getByRole('button', { name: /^This Mac/u }));

  const items = await screen.findAllByRole('menuitem');

  expect(items.map((item) => item.textContent)).toStrictEqual(['Open', 'Move Up']);
});
