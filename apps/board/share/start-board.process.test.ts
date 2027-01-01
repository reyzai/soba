import type { IncomingMessage } from 'node:http';

import { rm } from 'node:fs/promises';
import { get } from 'node:http';
import { text } from 'node:stream/consumers';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { WatchingCommand } from '#test/share/share-command.fixture.ts';

import { Agent } from '#test/share/agent.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';
import { writeIndex } from '#test/share/shop-project.fixture.ts';

const FORBIDDEN = 403;
const NOT_FOUND = 404;
const PARTIAL_CONTENT = 206;
const RANGE_NOT_SATISFIABLE = 416;

const WAIT = { interval: 50, timeout: 10_000 };

const PAGES = 'pages.localhost';

const ADDRESS = /http:\/\/localhost:(?<port>\d+)$/u;

let workspace: Workspace;

async function readPort(command: WatchingCommand): Promise<string> {
  const line = await command.readLines('Your board: ');

  return ADDRESS.exec(line)?.groups?.['port'] ?? '';
}

interface RequestOptions {
  readonly hostname?: string;
  readonly range?: string;
}

// Not every system finds a name under `localhost`, so the request names the host by itself.
async function request(
  port: string,
  file: string,
  { hostname = 'localhost', range }: RequestOptions = {},
): Promise<IncomingMessage> {
  const { promise, resolve } = Promise.withResolvers<IncomingMessage>();

  get(
    `http://localhost:${port}${file}`,
    { headers: { host: `${hostname}:${port}`, ...(range !== undefined && { range }) } },
    resolve,
  );

  return promise;
}

async function readPage(port: string, file: string): Promise<string> {
  return text(await request(port, file, { hostname: PAGES }));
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
    request(port, '/', { hostname: PAGES }),
  ]);

  expect(await text(board)).toContain('globalThis.sobaConfig');
  expect(pageOfBoard.statusCode).toBe(NOT_FOUND);
  expect(boardOfPages.statusCode).toBe(NOT_FOUND);
});

it.each([
  ['turns off the telemetry of Storybook', {}, 'disabled: 1'],
  [
    'leaves the telemetry of Storybook to a person who set it',
    { STORYBOOK_DISABLE_TELEMETRY: '0' },
    'disabled: 0',
  ],
])('%s', async (_title, variables, page) => {
  await workspace.savePage('web', 'telemetry');

  const command = await workspace.startBoard(['web'], variables);

  await waitForPage(await readPort(command), page);
});

it('builds the same sources only once when the build fails', async () => {
  await workspace.writeFiles({ 'apps/web/bin/page.js': '' });
  await workspace.savePage('web', 'broken, rewritten');

  const command = await workspace.startBoard(['web']);

  await command.readLines('The build of web failed.');

  const lines = await command.readLines('The sources of web');

  expect(lines).not.toContain('Building web.');
  expect(lines).toContain('The sources of web are the same as in the build that failed.');
});

it('answers no page of another name that leads to this computer', async () => {
  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);
  const { statusCode } = await request(port, '/', { hostname: 'evil.example.com' });

  expect(statusCode).toBe(FORBIDDEN);
});

it('lets the board alone show a page in a frame, and no page show the board', async () => {
  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);

  await waitForPage(port, 'web, first');

  const [board, file, page] = await Promise.all([
    request(port, '/'),
    request(port, '/index.html'),
    request(port, '/web/iframe.html', { hostname: PAGES }),
  ]);

  expect(board.headers['content-security-policy']).toBe("frame-ancestors 'none'");
  expect(file.headers['content-security-policy']).toBe("frame-ancestors 'none'");
  expect(page.headers['content-security-policy']).toBe(`frame-ancestors http://localhost:${port}`);
});

it('builds again after a change, and tells the open board', async () => {
  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);

  // The lines of the first build.
  await command.readLines('The board shows');

  const builds = await request(port, '/builds');

  await workspace.savePage('web', 'web, second');

  // The comments come first.
  const message = await text(builds.drop(1).take(1));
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
  expect(output).toContain('The build of web failed.');
  expect(await readPage(port, '/web/page.js')).toBe('web, first');
});

it('shows the last build while a new one of changed sources runs', async () => {
  const first = await workspace.startBoard(['web']);

  await waitForPage(await readPort(first), 'web, first');
  await first.stop();
  await workspace.savePage('web', 'web, slow');

  const second = await workspace.startBoard(['web']);
  const port = await readPort(second);

  expect(await second.readLines('Building')).toBe(
    'The board shows the last build of web. A new one follows.\nBuilding web.',
  );

  expect(await readPage(port, '/web/page.js')).toBe('web, first');

  await workspace.writeFiles({ finish: '' });

  await waitForPage(port, 'web, slow');
});

it('keeps the last build when a new one writes no Storybook, and says why', async () => {
  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);

  await waitForPage(port, 'web, first');
  await workspace.savePage('web', 'elsewhere');

  expect(await command.readLines('Your next save tries again.')).toContain('SBCONFIG_OUTPUT_DIR');
  expect(await readPage(port, '/web/page.js')).toBe('web, first');
});

it('builds again for sources that changed in the middle of their first build', async () => {
  await workspace.savePage('web', 'web, moving');

  const command = await workspace.startBoard(['web']);

  await command.readLines('The board shows');
  await command.readLines('The board shows');
  await workspace.savePage('web', 'web, moving');

  expect(await command.readLines('The board shows')).toContain('Building web.');
});

it('builds once for two commands of one project', async () => {
  await workspace.savePage('web', 'web, slow');

  const first = await workspace.startBoard(['web']);
  const firstPort = await readPort(first);

  await first.readLines('Building');

  const second = await workspace.startBoard(['web']);
  const secondPort = await readPort(second);

  await workspace.writeFiles({ finish: '' });

  await Promise.all([firstPort, secondPort].map(async (port) => waitForPage(port, 'web, slow')));

  expect(await second.readLines('The board shows')).not.toContain('Building');
});

it('starts after a command that ended in the middle of a build, and removes what it left', async () => {
  await workspace.savePage('web', 'web, slow');

  const first = await workspace.startBoard(['web']);

  await first.readLines('Building');
  await first.crash();
  await workspace.savePage('web', 'web, second');

  const second = await workspace.startBoard(['web']);

  await waitForPage(await readPort(second), 'web, second');

  expect(await workspace.listKeptBuilds('web')).toHaveLength(1);

  // The build of the first command still runs.
  await workspace.writeFiles({ finish: '' });
});

it('shows the other Storybooks when one does not build', async () => {
  await workspace.addApp('admin', 'admin, first');
  await workspace.savePage('web', 'broken');

  const command = await workspace.startBoard(['web', 'admin']);
  const port = await readPort(command);
  const output = await command.readLines('Your next save tries again.');

  expect(output).toContain('The build of web failed.');
  expect(output).toContain('No new build of web.');
  expect(await readPage(port, '/admin/page.js')).toBe('admin, first');
});

it('takes a corrected setting without a new start', async () => {
  const command = await workspace.startBoard(['missing']);
  const port = await readPort(command);

  await command.readLines('Your next save tries again.');

  await workspace.writeFiles({
    'soba.config.json': JSON.stringify({ storybooks: [{ app: 'apps/web', prefix: 'web' }] }),
  });

  await waitForPage(port, 'web, first');
});

it('takes its own builds for no source in a project that ignores no packages', async () => {
  await workspace.writeFiles({ '.gitignore': 'bin\ntmp\n' });

  const first = await workspace.startBoard(['web']);

  await first.readLines('The board shows');
  await first.stop();

  const second = await workspace.startBoard(['web']);

  await readPort(second);

  expect(await second.readLines('The board shows')).toBe('The board shows the build of web.');
});

it('ends with the next step in a folder without a Git repository', async () => {
  await rm(workspace.toPath('.git'), { recursive: true });

  const command = await workspace.startBoard(['web']);

  expect(await command.readLine()).toContain('Run `git init`');
  expect(await command.readLine()).toBe('The command ended.');
});

it('ends when it cannot follow the files, and leaves the port', async () => {
  await workspace.writeFiles({ '.git/index': 'broken' });

  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);

  expect(await command.readLines('The command ended.')).toContain('git ls-files');
  await expect(fetch(`http://localhost:${port}`)).rejects.toThrow('fetch failed');
});

it('answers a part of a file, and goes on after a request for a wrong part', async () => {
  const command = await workspace.startBoard(['web']);
  const port = await readPort(command);

  await waitForPage(port, 'web, first');

  const wrong = await request(port, '/web/page.js', { hostname: PAGES, range: 'bytes=5-2' });
  const part = await request(port, '/web/page.js', { hostname: PAGES, range: 'bytes=0-2' });

  expect(wrong.statusCode).toBe(RANGE_NOT_SATISFIABLE);
  expect(part.statusCode).toBe(PARTIAL_CONTENT);
  expect(await text(part)).toBe('web');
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
