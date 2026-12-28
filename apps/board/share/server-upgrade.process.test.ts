import { CONFIG, CONFIG_FILE } from '@soba/config';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ServerStack } from '#test/share/server-stack.fixture.ts';
import type { CommandResult } from '#test/share/share-command.fixture.ts';

import { BoardClient } from '#share/board-client.ts';
import { publishStories } from '#share/publish-stories.ts';
import { SERVICE_TOKEN } from '#test/share/access-edge.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const CLIENT = path.resolve(import.meta.dirname, '../test/client');
const BOARD = 'branch:main';

// What the package and the server from before the projects take. Both refuse every other field.
const OLD_CONFIG = CONFIG.omit({ project: true, symbol: true });

let client: string;
let stack: ServerStack;
let workspace: Workspace;

function toSettings(project?: string): string {
  return JSON.stringify({ name: 'Shop', project, storybooks: [{ app: 'shop', prefix: 'shop' }] });
}

function canOldPackageRead(settings: string): boolean {
  return OLD_CONFIG.safeParse(JSON.parse(settings)).success;
}

// The settings are in the copy of the client that a deployment uploads.
async function deployServer(settings: string): Promise<void> {
  await writeFile(path.join(client, CONFIG_FILE), settings);
  await stack.deploy(client);
}

// A package from before the projects sends the files alone, with no project and no repository.
async function publishWithOldPackage(): Promise<void> {
  const server = new BoardClient({
    address: stack.edge.address,
    board: BOARD,
    headers: new Headers({
      'cf-access-client-id': SERVICE_TOKEN.CF_ACCESS_CLIENT_ID,
      'cf-access-client-secret': SERVICE_TOKEN.CF_ACCESS_CLIENT_SECRET,
    }),
  });

  await publishStories(server, {
    config: undefined,
    storybooks: [{ folder: workspace.toPath('stories'), prefix: 'shop' }],
  });

  server.close();
}

async function publishWithNewPackage(settings: string): Promise<CommandResult> {
  await workspace.writeFiles({ [CONFIG_FILE]: settings });

  return workspace.run(
    ['--server', stack.edge.address, '--board', BOARD, 'shop=./stories'],
    SERVICE_TOKEN,
  );
}

async function readThreads(): Promise<string> {
  const response = await stack.edge.sendFromPage(`/api/boards/${BOARD}/threads`);

  return response.text();
}

async function readBoardNames(): Promise<readonly string[]> {
  const boards = await stack.edge.listBoards();

  return [...boards.matchAll(/"name":"(?<name>[^"]+)"/gu)].map(([, name = '']) => name);
}

// What the page asks before a person sets up a second project.
async function readNewProjectRefusal(): Promise<string> {
  const response = await stack.edge.sendFromPage('/api/projects/press-kit/availability');

  return response.text();
}

/*
 * The steps of the guide for a server that has boards already. Each step can take a day, and people publish in
 * between.
 */
describe('An existing server on its way to projects', () => {
  beforeAll(async () => {
    client = await mkdtemp(path.join(tmpdir(), 'soba-client-'));
    await cp(CLIENT, client, { recursive: true });
    await writeFile(path.join(client, CONFIG_FILE), toSettings());

    stack = await startServerStack(client);
    workspace = await Workspace.create('main');

    await workspace.build('stories', { 'page.js': 'shop' });
    await workspace.runGit('remote', 'add', 'origin', 'https://example.com/acme/shop.git');
  });

  afterAll(async () => {
    await workspace.remove();
    await stack.close();
    await rm(client, { recursive: true });
  });

  it('has a board with a comment', async () => {
    await publishWithOldPackage();

    const thread = await stack.edge.sendFromPage(`/api/boards/${BOARD}/threads`, {
      body: { anchor: null, place: 'shop', point: { x: 1, y: 1 }, text: 'From before' },
      method: 'POST',
    });

    expect(thread.ok).toBe(true);
    expect(await readBoardNames()).toStrictEqual([BOARD]);
  });

  it('refuses the new package while its settings name no project', async () => {
    const { code, output } = await publishWithNewPackage(toSettings('shop'));

    expect(code).toBe(1);
    expect(output).toContain('name no project');
    expect(await readNewProjectRefusal()).toBe('{"refusal":"NO_DEFAULT_PROJECT"}');
    expect(await readBoardNames()).toStrictEqual([BOARD]);
  });

  it('names its project first, in the deployment alone, so the old package goes on', async () => {
    await deployServer(toSettings('shop'));
    await publishWithOldPackage();

    // The old package refuses the project in the settings of its repository.
    expect(canOldPackageRead(toSettings('shop'))).toBe(false);
    expect(canOldPackageRead(toSettings())).toBe(true);
    expect(await readNewProjectRefusal()).toBe('{"refusal":null}');
    expect(await readBoardNames()).toStrictEqual([BOARD]);
    expect(await readThreads()).toContain('From before');
  });

  it('takes the new package and the project of its repository to the same board', async () => {
    const { code } = await publishWithNewPackage(toSettings('shop'));

    expect(code).toBe(0);
    expect(await readBoardNames()).toStrictEqual([BOARD]);
    expect(await readThreads()).toContain('From before');
  });

  it('keeps the old package on that board after the new one published', async () => {
    await publishWithOldPackage();

    expect(await readBoardNames()).toStrictEqual([BOARD]);
    expect(await readThreads()).toContain('From before');
  });

  it('moves no board when its settings name another project later', async () => {
    await deployServer(toSettings('other'));

    const { output } = await publishWithNewPackage(toSettings('shop'));

    expect(output).toContain(`to ${BOARD}.`);
  });
});
