import { LOCAL_PORT } from '@soba/config';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { afterEach, expect, it } from 'vitest';
import { z } from 'zod';

import { Agent } from '#test/share/agent.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';
import { START_COMMAND, writeIndex } from '#test/share/shop-project.fixture.ts';

const CONFIG = {
  commands: { start: START_COMMAND },
  storybooks: [
    { app: 'shop', prefix: 'shop' },
    { app: 'admin', prefix: 'admin' },
  ],
};

const PAGE = z.object({ page: z.string() });
const PAGES = z.object({ missingStorybooks: z.array(z.string()), pages: z.array(PAGE) });

const ends: (() => Promise<void>)[] = [];

// A worktree whose shop has one page, and whose admin nobody built.
async function createWorktree(page: string): Promise<Workspace> {
  const workspace = await Workspace.create('feat/cart');

  ends.push(async () => workspace.remove());

  await workspace.writeFiles({ 'soba.config.json': JSON.stringify(CONFIG) });
  await workspace.build('shop/storybook-static', { 'index.json': writeIndex([[page, 'Empty']]) });

  return workspace;
}

async function startAgent(workspace: Workspace, port?: number): Promise<Agent> {
  const agent = await Agent.start(workspace, port);

  ends.push(async () => agent.stop());

  return agent;
}

// A program that is no board. It answers each address with a page.
async function startOtherProgram(): Promise<number> {
  const server = createServer((_request, response) => {
    response.end('<html></html>');
  });

  server.listen(0);
  await once(server, 'listening');

  ends.push(async () => {
    server.close();
    await once(server, 'close');
  });

  return z.object({ port: z.number() }).parse(server.address()).port;
}

afterEach(async () => {
  await Promise.all(ends.splice(0).map(async (end) => end()));
});

it('is the one of the worktree of the agent, whatever port it has', async () => {
  const cart = await createWorktree('Cart');
  const orders = await createWorktree('Orders');

  await cart.startDevServer(LOCAL_PORT);
  await orders.startDevServer(LOCAL_PORT);

  const agents = await Promise.all([startAgent(cart), startAgent(orders)]);
  const answers = await Promise.all(agents.map(async (agent) => agent.readJson('search_board')));

  expect(answers).toMatchObject([{ pages: [{ page: 'Cart' }] }, { pages: [{ page: 'Orders' }] }]);
});

it('is never the one of another worktree, and the failure names that one', async () => {
  const cart = await createWorktree('Cart');
  const orders = await createWorktree('Orders');
  const agent = await startAgent(cart, await orders.startDevServer());

  const failure = await agent.readFailure('search_board');

  expect(failure).toContain(orders.toPath('.'));
  expect(failure).toContain(START_COMMAND);
});

it('is no other program on the port', async () => {
  const agent = await startAgent(await createWorktree('Cart'), await startOtherProgram());

  expect(await agent.readFailure('search_board')).toContain(START_COMMAND);
});

it('shows the built Storybooks, and names the one that is not built', async () => {
  const workspace = await createWorktree('Cart');
  const agent = await startAgent(workspace, await workspace.startDevServer());

  const answer = PAGES.parse(await agent.readJson('search_board'));

  expect(answer).toStrictEqual({ missingStorybooks: ['admin'], pages: [{ page: 'Cart' }] });

  expect(await agent.readFailure('show_on_board', { stateId: 'admin/orders--empty' })).toContain(
    'admin',
  );
});

it('starts with the package manager that the project allows', async () => {
  const workspace = await createWorktree('Cart');

  await workspace.writeFiles({
    'package.json': JSON.stringify({ devEngines: { packageManager: { name: 'pnpm' } } }),
    'soba.config.json': JSON.stringify({ storybooks: CONFIG.storybooks }),
  });

  const agent = await startAgent(workspace, await startOtherProgram());

  expect(await agent.readFailure('search_board')).toContain('pnpm dlx @reyzai/soba@latest start');
});
