import { CONFIG_FILE } from '@soba/config';
import { createServerAdapter } from '@whatwg-node/server';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { AccessEdge } from '#test/share/access-edge.fixture.ts';
import type { ServerStack } from '#test/share/server-stack.fixture.ts';
import type { CommandResult } from '#test/share/share-command.fixture.ts';

import { toLiveBoard } from '#server/live-board.ts';
import { toVersionPath } from '#server/version-path.ts';
import { listenOnFreePort } from '#share/listen-on-free-port.ts';
import { PERSON_ID, SERVICE_TOKEN } from '#test/share/access-edge.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const BRANCH = 'feat/menu';
const PASSWORD = 'ghp_password';

let edge: AccessEdge;
let project = 0;
let stack: ServerStack;
let workspace: Workspace;

async function writeSettings(id: string): Promise<void> {
  const config = {
    locales: ['de'],
    name: 'Press kit',
    project: id,
    server: { address: edge.address },
    storybooks: [{ app: 'press', prefix: 'press' }],
  };

  await workspace.writeFiles({ [CONFIG_FILE]: JSON.stringify(config) });
}

// Each test has a project of its own, on one server.
function toProjectId(): string {
  return `press-${String(project)}`;
}

async function publish(...options: readonly string[]): Promise<CommandResult> {
  return workspace.run(['--server', edge.address, ...options, 'press=./stories']);
}

async function publishAsCi(board = 'branch:main'): Promise<CommandResult> {
  const args = ['--server', edge.address, '--board', board, 'press=./stories'];

  return workspace.run(args, SERVICE_TOKEN);
}

async function readProjects(): Promise<string> {
  const response = await edge.sendFromPage('/api/projects');

  return response.text();
}

beforeAll(async () => {
  stack = await startServerStack();
  ({ edge } = stack);
});

afterAll(async () => {
  await stack.close();
});

beforeEach(async () => {
  project += 1;
  workspace = await Workspace.create(BRANCH);

  await workspace.signIn(edge.address, edge.personToken);
  await workspace.build('stories', { 'page.js': 'press' });
  await writeSettings(toProjectId());
  await workspace.runGit('remote', 'add', 'origin', 'https://example.com/acme/press.git');
});

afterEach(async () => {
  await workspace.remove();
});

it('publishes to a board of the project, with the settings of the project', async () => {
  const { code, output } = await publish();
  const board = `${toProjectId()}:${toLiveBoard(PERSON_ID, BRANCH)}`;
  const version = edge.published.at(-1) ?? '';
  const settings = await edge.readStory(`${toVersionPath(board, version)}/${CONFIG_FILE}`);

  expect(code).toBe(0);
  expect(output).toContain(`to ${board}`);
  expect(JSON.parse(settings)).toMatchObject({ locales: ['de'], name: 'Press kit' });
  // The file is for the page, which shows neither the server nor a folder.
  expect(settings).not.toContain(edge.address);
});

it('publishes the default project of the server under the names from before the projects', async () => {
  await writeSettings('shop');

  const { output } = await publishAsCi();

  expect(output).toContain('to branch:main.');
});

it('takes the name of a board from its address, with the project in it', async () => {
  const board = `${toProjectId()}:branch:main`;
  const { output } = await publishAsCi(board);

  expect(output).toContain(`to ${board}.`);
});

describe('knows the repository again', () => {
  it.each([
    ['with a password', `https://alice:${PASSWORD}@example.com/acme/press.git`],
    ['with a user alone', `https://${PASSWORD}@example.com/acme/press`],
    ['over SSH', 'git@example.com:acme/press.git'],
    ['over SSH with a port', 'ssh://git@example.com:2222/acme/press.git'],
    ['over HTTPS with a port', 'https://example.com:8443/acme/press/'],
    // Two repositories on one host that differ in this alone are taken for one.
    ['with capital letters', 'https://Example.com/Acme/Press.git'],
  ])('%s', async (_title, address) => {
    await publishAsCi();
    await workspace.runGit('remote', 'set-url', 'origin', address);

    const { code, output } = await publishAsCi();

    expect(code).toBe(0);
    expect(output).not.toContain(PASSWORD);
    expect(await readProjects()).not.toMatch(/example|acme|ghp_/u);
  });

  it('in the clone of a fork that knows the first repository', async () => {
    await publishAsCi();
    await workspace.runGit('remote', 'rename', 'origin', 'upstream');
    await workspace.runGit('remote', 'add', 'origin', 'https://example.com/bob/press.git');

    const { code } = await publishAsCi();

    expect(code).toBe(0);
  });

  it('by its first commit when it has no remote', async () => {
    await workspace.runGit('remote', 'remove', 'origin');
    await workspace.saveCommit();
    await publishAsCi();
    await workspace.saveCommit();

    const { code } = await publishAsCi();

    expect(code).toBe(0);
  });
});

describe('refuses', () => {
  it.each([
    ['a fork', 'https://example.com/bob/press.git'],
    ['another host', 'https://git.example.org/acme/press.git'],
    ['another repository that has a password', `https://${PASSWORD}@example.com/acme/shop.git`],
  ])('%s, and says what to do', async (_title, address) => {
    await publishAsCi();
    await workspace.runGit('remote', 'set-url', 'origin', address);

    const { code, output } = await publishAsCi();

    expect(code).toBe(1);
    expect(output).toContain('Another repository publishes this project.');
    expect(output).toContain('soba link');
    expect(output).not.toContain(PASSWORD);
  });

  it('a repository with another first commit and no remote', async () => {
    await workspace.runGit('remote', 'remove', 'origin');
    await workspace.saveCommit();
    await publishAsCi();
    await workspace.runGit('switch', '--orphan', 'other');
    await workspace.build('stories', { 'page.js': 'other' });
    await writeSettings(toProjectId());
    await workspace.saveCommit();

    const { output } = await publishAsCi();

    expect(output).toContain('Another repository publishes this project.');
  });

  it('a shallow clone without a remote, whose first commit is not the real one', async () => {
    await workspace.saveCommit();
    await workspace.saveCommit();

    const commit = await workspace.runGit('rev-parse', 'HEAD');

    await workspace.runGit('remote', 'remove', 'origin');
    await workspace.writeFiles({ '.git/shallow': commit });

    const { code, output } = await publishAsCi();

    expect(code).toBe(1);
    expect(output).toContain('shallow clone');
    expect(output).toContain('git remote add origin');
    expect(await readProjects()).not.toContain(toProjectId());
  });

  it('a server from before the projects', async () => {
    const { requestListener } = createServerAdapter(() =>
      Response.json({ name: 'Acme', version: '0.1.0' }),
    );

    const server = createServer(requestListener);
    const address = `http://localhost:${await listenOnFreePort(server)}`;

    await workspace.signIn(address, edge.personToken);

    const { code, output } = await workspace.run(['--server', address, 'press=./stories']);

    expect(code).toBe(1);
    expect(output).toContain('runs an older Soba, which knows no projects');

    server.close();
    await once(server, 'close');
  });
});

describe('A moved repository', () => {
  beforeEach(async () => {
    await publishAsCi();
    await workspace.runGit('remote', 'set-url', 'origin', 'git@example.org:acme/press-kit.git');
  });

  it('publishes again after a person links it, who reads first what changes', async () => {
    const { code, output } = await workspace.runLink('y\n');
    const published = await publishAsCi();

    expect(code).toBe(0);
    expect(output).toContain('example.org/acme/press-kit');
    expect(output).toContain(`“Press kit” (${toProjectId()}) on ${edge.address}`);
    expect(output.indexOf('Link it?')).toBeLessThan(output.indexOf('Linked.'));
    expect(published.code).toBe(0);
  });

  it.each(['', 'n\n'])('stays refused after another answer: %j', async (answer) => {
    const { output } = await workspace.runLink(answer);
    const published = await publishAsCi();

    expect(output).toContain('Nothing changed.');
    expect(published.code).toBe(1);
  });

  it('cannot be linked by CI', async () => {
    const { code, output } = await workspace.runLink('y\n', SERVICE_TOKEN);
    const published = await publishAsCi();

    expect(code).toBe(1);
    expect(output).toContain('Only a person links a repository');
    expect(published.code).toBe(1);
  });
});
