import type { IncomingMessage } from 'node:http';

import { get } from 'node:http';
import { text } from 'node:stream/consumers';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { WatchingCommand } from '#test/share/share-command.fixture.ts';

import { Agent } from '#test/share/agent.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';
import { writeIndex } from '#test/share/shop-project.fixture.ts';

const FORBIDDEN = 403;
const NOT_FOUND = 404;

const WAIT = { interval: 50, timeout: 10_000 };

const ADDRESS = /http:\/\/localhost:(?<port>\d+)$/u;

let workspace: Workspace;

async function readPort(command: WatchingCommand): Promise<string> {
  const line = await command.readLines('Your board: ');

  return ADDRESS.exec(line)?.groups?.['port'] ?? '';
}

// Not every system finds a name under `localhost`, so the request names the host by itself.
async function request(
  port: string,
  file: string,
  hostname = 'localhost',
): Promise<IncomingMessage> {
  const { promise, resolve } = Promise.withResolvers<IncomingMessage>();

  get(`http://localhost:${port}${file}`, { headers: { host: `${hostname}:${port}` } }, resolve);

  return promise;
}

async function readPage(port: string, file: string): Promise<string> {
  return text(await request(port, file, 'pages.localhost'));
}

async function waitForPage(port: string, page: string): Promise<void> {
  await vi.waitFor(async () => {
    expect(await readPage(port, '/web/page.js')).toBe(page);
  }, WAIT);
}

beforeEach(async () => {
  workspace = await Workspace.create('feat/new-charts');

  await workspace.addApp('web', 'web, first');
});

afterEach(async () => {
  await workspace.remove();
});

it('builds the Storybooks, and serves the board and their pages on two hostnames', async () => {
  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);

  await waitForPage(port, 'web, first');

  const [board, pageOfBoard, boardOfPages] = await Promise.all([
    request(port, '/'),
    request(port, '/web/page.js'),
    request(port, '/', 'pages.localhost'),
  ]);

  expect(await text(board)).toContain('globalThis.sobaConfig');
  expect(pageOfBoard.statusCode).toBe(NOT_FOUND);
  expect(boardOfPages.statusCode).toBe(NOT_FOUND);
});

it('answers no page of another name that leads to this computer', async () => {
  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);
  const { statusCode } = await request(port, '/', 'evil.example.com');

  expect(statusCode).toBe(FORBIDDEN);
});

it('builds again after a change, and tells the open board', async () => {
  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);

  // The lines of the first build.
  await command.readLines('The board shows');

  const builds = await request(port, '/builds');

  await workspace.savePage('web', 'web, second');

  const message = await text(builds.take(1));
  const lines = await command.readLines('The board shows');

  expect(message).toBe('data: web\n\n');
  expect(lines).toBe('Building web.\nThe board shows the build of web.');
  expect(await readPage(port, '/web/page.js')).toBe('web, second');
});

it('shows the last build at the next start, without a new one', async () => {
  const first = await workspace.startBoard(['web']);

  await waitForPage(await readPort(first), 'web, first');
  await first.stop();

  const second = await workspace.startBoard(['web']);
  const port = await readPort(second);

  await waitForPage(port, 'web, first');
  await workspace.savePage('web', 'broken');

  const output = await second.readLines('Your next save tries again.');

  expect(output.match(/Building .*/gu)).toStrictEqual(['Building web.']);
  expect(await readPage(port, '/web/page.js')).toBe('web, first');
});

it('shows its states to an agent in the same project', async () => {
  await workspace.writeFiles({ 'apps/web/index.json': writeIndex([['Cart', 'Empty']]) });

  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);

  await waitForPage(port, 'web, first');

  const agent = await Agent.start(workspace, Number(port));
  const answer = await agent.readJson('search_board');

  await agent.stop();

  expect(answer).toMatchObject({ missingStorybooks: [], pages: [{ page: 'Cart' }] });
});
