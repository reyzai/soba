import type { AgentState } from '@soba/desktop/shell';

import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { user } from '#test/render/commands.ts';
import {
  answerPluginChange,
  failPluginChange,
  SERVER_COMMAND,
  setAgents,
  watchApp,
} from '#test/render/mac-app.ts';
import { openSettings } from '#test/render/open-settings.ts';
import { renderBoard } from '#test/render/render-board.tsx';

function setStates(claudeCode: AgentState, codex: AgentState): void {
  setAgents({ claudeCode, codex, hasNode: true, udon: 'notFound' });
}

function refusePlugin(): void {
  answerPluginChange(false);
}

async function openAgents(): Promise<HTMLElement> {
  renderBoard();
  await openSettings('Agents');

  return screen.findByRole('tabpanel', { name: 'Agents' });
}

it('stands in the settings only inside the Mac app', async () => {
  renderBoard();

  const dialog = await openSettings();

  expect(within(dialog).queryByRole('tab', { name: 'Agents' })).toBeNull();
});

describe('The agents', () => {
  it('show Installed after one press', async () => {
    const calls = watchApp();

    setStates('notInstalled', 'notFound');

    const pane = await openAgents();

    await user.click(await within(pane).findByRole('button', { name: 'Install Claude Code' }));

    expect(calls).toContainEqual({ agent: 'claudeCode', command: 'install_plugin' });

    const button = within(pane).getByRole('button', { name: 'Install Claude Code' });

    // The person keeps the place in the pane while the button waits.
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(button);

    setStates('installed', 'notFound');
    answerPluginChange(true);

    const status = await within(pane).findByText('Installed');

    expect(status.getAttribute('role')).toBe('status');
    expect(document.activeElement).toBe(button);
    expect(within(pane).getByRole('button', { name: 'Remove Claude Code' })).toBeTruthy();
    expect(within(pane).getAllByText('Not found on this Mac')).toHaveLength(2);
    expect(within(pane).queryByRole('button', { name: /Codex/u })).toBeNull();
  });

  it('do not wait for each other', async () => {
    watchApp();
    setStates('notInstalled', 'notInstalled');

    const pane = await openAgents();

    await user.click(await within(pane).findByRole('button', { name: 'Install Codex' }));
    await user.click(within(pane).getByRole('button', { name: 'Install Claude Code' }));
    setStates('installed', 'notInstalled');
    answerPluginChange(true);

    const done = await within(pane).findByRole('button', { name: 'Remove Claude Code' });
    const waiting = within(pane).getByRole('button', { name: 'Install Codex' });

    expect(done.getAttribute('aria-disabled')).not.toBe('true');
    expect(waiting.getAttribute('aria-disabled')).toBe('true');
  });

  it('can be updated and removed', async () => {
    const calls = watchApp();

    setStates('outdated', 'installed');

    const pane = await openAgents();

    await user.click(await within(pane).findByRole('button', { name: 'Update Claude Code' }));
    answerPluginChange(true);
    await user.click(await within(pane).findByRole('button', { name: 'Remove Codex' }));

    expect(calls).toContainEqual({ agent: 'claudeCode', command: 'install_plugin' });
    expect(calls).toContainEqual({ agent: 'codex', command: 'remove_plugin' });
  });

  it.each([
    ['refuses the plugin', refusePlugin],
    ['does not hear the app', failPluginChange],
  ])('say so when one of them %s', async (_what, endChange) => {
    const calls = watchApp();

    setStates('notInstalled', 'notInstalled');

    const pane = await openAgents();

    await user.click(await within(pane).findByRole('button', { name: 'Install Codex' }));
    endChange();

    const alert = await within(pane).findByRole('alert');

    expect(alert.textContent).toBe('Install failed');

    await user.click(within(pane).getByRole('button', { name: 'Try again Codex' }));

    expect(calls.filter(({ command }) => command === 'install_plugin')).toHaveLength(2);
    endChange();

    expect(await within(pane).findByRole('alert')).toBeTruthy();

    setStates('notInstalled', 'installed');
    fireEvent.focus(globalThis.window);

    expect(await within(pane).findByRole('button', { name: 'Remove Codex' })).toBeTruthy();
    expect(within(pane).queryByRole('alert')).toBeNull();
  });

  it.each([
    ['is turned off', { button: 'Remove Codex', state: 'disabled', text: 'Turned off' }],
    [
      'is only partly gone',
      { button: 'Try again Codex', state: 'partlyRemoved', text: 'Removal failed' },
    ],
  ] as const)('can lose a plugin that %s', async (_what, { button, state, text }) => {
    const calls = watchApp();

    setStates('notFound', state);

    const pane = await openAgents();

    expect(await within(pane).findByText(text)).toBeTruthy();

    await user.click(within(pane).getByRole('button', { name: button }));

    expect(calls).toContainEqual({ agent: 'codex', command: 'remove_plugin' });
  });

  it('stay as they are when somebody else installed Soba there', async () => {
    watchApp();
    setStates('installedByOther', 'installedByOther');

    const pane = await openAgents();

    expect(await within(pane).findAllByText('Installed outside this app')).toHaveLength(2);
    expect(within(pane).queryByRole('button', { name: /Claude Code|Codex/u })).toBeNull();
  });

  it('are asked again after a press, and when the person comes back', async () => {
    watchApp();
    setStates('failing', 'notInstalled');

    const pane = await openAgents();
    const again = await within(pane).findByRole('button', { name: 'Try again Claude Code' });

    setStates('notInstalled', 'notInstalled');
    await user.click(again);

    expect(await within(pane).findByRole('button', { name: 'Install Claude Code' })).toBeTruthy();

    setStates('installed', 'notInstalled');
    fireEvent.focus(globalThis.window);

    expect(await within(pane).findByRole('button', { name: 'Remove Claude Code' })).toBeTruthy();
  });

  it('start with Udon', async () => {
    const calls = watchApp();

    setAgents({
      claudeCode: 'notInstalled',
      codex: 'notInstalled',
      hasNode: true,
      udon: 'notInstalled',
    });

    const pane = await openAgents();
    const buttons = await within(pane).findAllByRole('button', { name: /^Install/u });

    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Install Udon',
      'Install Claude Code',
      'Install Codex',
    ]);

    await user.click(within(pane).getByRole('button', { name: 'Install Udon' }));

    expect(calls).toContainEqual({ agent: 'udon', command: 'install_plugin' });
  });

  it('ask for an update of an Udon that cannot take Soba yet', async () => {
    watchApp();
    setAgents({ claudeCode: 'notFound', codex: 'notFound', hasNode: true, udon: 'tooOld' });

    const pane = await openAgents();

    expect(await within(pane).findByText('Update Udon first')).toBeTruthy();
    expect(within(pane).queryByRole('button', { name: /Udon/u })).toBeNull();
  });

  it('leave out Udon in an app that does not know it', async () => {
    watchApp({ hasAgentNames: false });
    setStates('notInstalled', 'notInstalled');

    const pane = await openAgents();

    expect(await within(pane).findByRole('button', { name: 'Install Codex' })).toBeTruthy();
    expect(within(pane).queryByText('Udon')).toBeNull();
  });

  it('can be installed in an app of an earlier version, which shows no state before its own question', async () => {
    const calls = watchApp({ hasAgentNames: false });

    setAgents(null);

    const pane = await openAgents();

    await user.click(await within(pane).findByRole('button', { name: 'Install Codex' }));

    expect(calls).toContainEqual({ agent: 'codex', command: 'install_plugin' });

    setStates('notFound', 'installed');
    answerPluginChange(true);

    expect(await within(pane).findByRole('button', { name: 'Remove Codex' })).toBeTruthy();
  });
});

it('names the Node.js that the MCP server needs when the app did not find it', async () => {
  watchApp();
  setAgents({ claudeCode: 'installed', codex: 'installed', hasNode: false, udon: 'notFound' });

  const pane = await openAgents();

  expect(await within(pane).findByText(/needs Node\.js 26 or newer/u)).toBeTruthy();
});

it('gives the command for another agent', async () => {
  watchApp();
  setStates('notFound', 'notFound');

  const pane = await openAgents();

  expect(within(pane).getByText(SERVER_COMMAND)).toBeTruthy();

  await user.click(within(pane).getByRole('button', { name: 'Copy the command' }));

  await expect(navigator.clipboard.readText()).resolves.toBe(SERVER_COMMAND);
});

it.each([
  { hasAgentRuns: true, name: 'opens the switches of the app for the runs of a mention' },
  { hasAgentRuns: false, name: 'has no switches in an app that starts no agents' },
])('$name', async ({ hasAgentRuns }) => {
  const calls = watchApp({ hasAgentRuns });

  setStates('installed', 'installed');

  const pane = await openAgents();
  const button = within(pane).queryByRole('button', { name: 'Change internet and MCP servers' });

  expect(button !== null).toBe(hasAgentRuns);

  if (button !== null) {
    await user.click(button);

    expect(calls.map(({ command }) => command)).toContain('open_agent_access');
  }
});
