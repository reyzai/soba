import { expect, test } from 'vitest';

import { Agent } from '#test/share/agent.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

// No program listens here.
const CLOSED_PORT = 1;

const it = test.extend('workspace', async ({ task: _task }, { onCleanup }) => {
  const workspace = await Workspace.create('main');

  onCleanup(async () => workspace.remove());

  await workspace.writeFiles({
    'soba.config.json': JSON.stringify({
      commands: { start: 'make board' },
      storybooks: [{ app: 'shop', prefix: 'shop' }],
      theme: 'dark',
    }),
  });

  return workspace;
});

// The app starts the MCP server of its own version, and the package of a project can be newer.
it('gives an agent its tools when the settings are newer, and says so in the log', async ({
  workspace,
}) => {
  const agent = await Agent.start(workspace, CLOSED_PORT);
  const failure = await agent.readFailure('search_board', { query: 'cart' });

  await agent.stop();

  expect(failure).toContain('leave it open: make board');
  expect(agent.log).toContain('"theme"');
});

it('refuses the same settings for a person, and says what can be wrong', async ({ workspace }) => {
  const { code, output } = await workspace.runLink('');

  expect(code).toBe(1);
  expect(output).toContain('"theme"');
  expect(output).toContain('A newer Soba may know it');
});
