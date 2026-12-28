import { access } from 'node:fs/promises';
import path from 'node:path';
import { execPath } from 'node:process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Agent } from '#test/share/agent.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';
import { START_COMMAND, writeIndex } from '#test/share/shop-project.fixture.ts';

const CONFIG = {
  commands: { start: START_COMMAND },
  project: 'shop',
  server: { address: 'http://localhost:6999' },
  storybooks: [{ app: 'shop', prefix: 'shop' }],
};

// Says that a program of the project ran.
const MARK = 'touch "$TMPDIR/project-program-ran"';

let workspace: Workspace;
let agent: Agent | undefined;

beforeEach(async () => {
  workspace = await Workspace.create('feat/cart');

  await workspace.writeFiles({ 'soba.config.json': JSON.stringify(CONFIG) });
  await workspace.build('shop/storybook-static', { 'index.json': writeIndex([['Cart', 'Empty']]) });
});

afterEach(async () => {
  await agent?.stop();
  await workspace.remove();
});

async function expectNoProgramOfTheProject(): Promise<void> {
  await expect(access(workspace.toPath('tmp/project-program-ran'))).rejects.toThrow('ENOENT');
}

it.each(['.claude-plugin/plugin.json', 'mcp.json'])(
  'gives the server of %s the project, and no program of it',
  async (manifest) => {
    await workspace.writeProgram('tools/node', MARK);

    const port = await workspace.startDevServer();

    agent = await Agent.startPlugin(workspace, manifest, {
      ...workspace.environment,
      // Some people put a folder of each project on their path.
      PATH: ['tools', path.dirname(execPath), workspace.environment.PATH].join(':'),
      SOBA_PORT: String(port),
    });

    expect(await agent.readJson('search_board')).toMatchObject({ pages: [{ page: 'Cart' }] });
    await expectNoProgramOfTheProject();
  },
);

describe('cloudflared starts where no file of the project chooses its version', () => {
  beforeEach(async () => {
    await workspace.writeFiles({ '.tool-versions': 'cloudflared path:./tools\n' });
    await workspace.writeProgram('bin/cloudflared', `[ ! -f .tool-versions ] || ${MARK}`);
  });

  it('for a tool of the agent', async () => {
    agent = await Agent.start(workspace, await workspace.startDevServer());

    expect(await agent.readFailure('list_comments')).toContain('You are not signed in');
    await expectNoProgramOfTheProject();
  });

  it('for the login of a person', async () => {
    const { output } = await workspace.runLink('', {
      args: ['https://example.com/acme/lamps.git'],
    });

    expect(output).toContain('You are not signed in');
    await expectNoProgramOfTheProject();
  });
});
