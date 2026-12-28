import type { AgentState } from '@soba/desktop/shell';

import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
  setAgents({ claudeCode, codex, hasNode: true });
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

    expect(
      within(pane).getByRole<HTMLButtonElement>('button', { name: 'Install Claude Code' }).disabled,
    ).toBe(true);

    setStates('installed', 'notFound');
    answerPluginChange(true);

    expect(await within(pane).findByText(/^Installed/u)).toBeTruthy();
    expect(within(pane).getByRole('button', { name: 'Remove Claude Code' })).toBeTruthy();
    expect(within(pane).getByText('Not found on this Mac.')).toBeTruthy();
    expect(within(pane).queryByRole('button', { name: /Codex/u })).toBeNull();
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
    watchApp();
    setStates('notInstalled', 'notInstalled');

    const pane = await openAgents();

    await user.click(await within(pane).findByRole('button', { name: 'Install Codex' }));
    endChange();

    const alert = await within(pane).findByRole('alert');

    expect(alert.textContent).toMatch(/failed/u);
    expect(within(pane).getByRole('button', { name: 'Install Codex' })).toBeTruthy();

    setStates('notInstalled', 'installed');
    fireEvent.focus(globalThis.window);

    expect(await within(pane).findByRole('button', { name: 'Remove Codex' })).toBeTruthy();
    expect(within(pane).queryByRole('alert')).toBeNull();
  });

  it('stay as they are when somebody else installed Soba there', async () => {
    watchApp();
    setStates('installedByOther', 'installedByOther');

    const pane = await openAgents();

    expect(await within(pane).findAllByText('Installed outside of this app.')).toHaveLength(2);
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

  it('stay hidden from a board until the person sets one up', async () => {
    const calls = watchApp();

    setAgents(null);

    const pane = await openAgents();

    await user.click(await within(pane).findByRole('button', { name: 'Set up… Codex' }));

    expect(calls).toContainEqual({ agent: 'codex', command: 'install_plugin' });

    setStates('notFound', 'installed');
    answerPluginChange(true);

    await waitFor(() => {
      expect(within(pane).queryByRole('button', { name: /Set up/u })).toBeNull();
    });
  });
});

it('says that the MCP server needs Node.js when the app did not find it', async () => {
  watchApp();
  setAgents({ claudeCode: 'installed', codex: 'installed', hasNode: false });

  const pane = await openAgents();

  expect(await within(pane).findByText(/did not find Node\.js/u)).toBeTruthy();
});

it('gives the command for another agent', async () => {
  watchApp();
  setStates('notFound', 'notFound');

  const pane = await openAgents();

  expect(within(pane).getByText(SERVER_COMMAND)).toBeTruthy();
  expect(within(pane).getByRole('button', { name: 'Copy the command' })).toBeTruthy();
});
