import { CODE_MAP, CODE_MAP_FILE } from '@soba/bridge/code-map';
import { writeFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SeenPage } from '#server/page-uses.ts';
import type { ChangeScope, LocalChanges } from '#src/change-scope.ts';
import type { WatchingCommand } from '#test/share/share-command.fixture.ts';

import { CHANGE_SCOPES, LOCAL_CHANGES } from '#src/change-scope.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const WAIT = { interval: 200, timeout: 60_000 };
const NO_CONTENT = 204;
const FORBIDDEN = 403;
const NOT_FOUND = 404;

const QUESTION_FILE = 'node_modules/.cache/soba/question';

const PAGES = {
  'apps/web/button.js': "export const Button = () => '<button>Buy</button>';",
  'apps/web/cart.stories.js':
    "import { Button } from './button.js';\nexport const show = () => '<h1>Cart</h1>' + Button();",
  'apps/web/help.stories.js': "export const show = () => '<h1>Help</h1>';",
};

const NEW_BUTTON = "export const Button = () => '<button>Pay now</button>';";
const NEW_HELP = "export const show = () => '<h1>Help and answers</h1>';";

const PRINT_LENGTH = 64;
const SAME_PRINT = 'a'.repeat(PRINT_LENGTH);

let workspace: Workspace;

async function readBuildFile(address: string, file: string): Promise<string> {
  const response = await fetch(`${address.replace('localhost', 'pages.localhost')}/${file}`);

  return response.text();
}

// The cart runs every function of the two files.
async function readFunctions(address: string, build: string): Promise<string[]> {
  const content = await readBuildFile(address, `${build}/${CODE_MAP_FILE}`);
  const { modules } = CODE_MAP.parse(JSON.parse(content));

  return ['button.js', 'cart.stories.js'].flatMap(
    (file) => modules[file]?.parts.flatMap(({ functions }) => functions.map(({ id }) => id)) ?? [],
  );
}

// The scripts in the page of a build, as the page itself reads them.
async function readScripts(address: string, build: string): Promise<string[]> {
  const html = await readBuildFile(address, `${build}/iframe.html`);

  return [...html.matchAll(/<script[^>]* src="(?<src>[^"]+)"/gu)].map(
    ({ groups }) => groups?.['src'] ?? '',
  );
}

// Tells what the board tells after somebody looked at the cart.
async function sendPage(
  address: string,
  page: Pick<SeenPage, 'build' | 'print'> & Partial<SeenPage>,
): Promise<void> {
  const [functions, scripts] = await Promise.all([
    readFunctions(address, page.build),
    readScripts(address, page.build),
  ]);

  const use = { classes: [], functions, id: 'web/cart', scripts, view: '1440 900' };

  const { status } = await fetch(`${address}/page-uses`, {
    body: JSON.stringify({ pages: [{ ...use, ...page }] }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  });

  expect(status).toBe(NO_CONTENT);
}

// Runs the action, and waits until the board tells that it compared again.
async function waitForStep(address: string, act: () => Promise<void>): Promise<void> {
  const { body } = await fetch(`${address}/builds`);

  await act();

  let text = '';

  for await (const part of body?.pipeThrough(new TextDecoderStream()) ?? []) {
    text += part;

    if (text.includes('event: changes')) {
      return;
    }
  }

  throw new Error('The board ended the stream.');
}

async function startPages(): Promise<{ address: string; command: WatchingCommand }> {
  const command = await workspace.startPages('web');
  const line = await command.readLines('Your board: ');

  await command.readLines('The board shows the build');

  return { address: line.replace('Your board: ', ''), command };
}

async function readChanges(address: string, scope: ChangeScope): Promise<LocalChanges> {
  const response = await fetch(`${address}/changes/${scope}`);

  return LOCAL_CHANGES.parse(await response.json());
}

async function waitForChanges(address: string, scope: ChangeScope): Promise<LocalChanges> {
  return vi.waitFor(async () => {
    const changes = await readChanges(address, scope);

    expect(changes.isDone).toBe(true);

    return changes;
  }, WAIT);
}

async function readScopes(address: string): Promise<readonly ChangeScope[]> {
  const response = await fetch(`${address}/changes`);
  const { scopes } = CHANGE_SCOPES.parse(await response.json());

  return scopes;
}

beforeEach(async () => {
  workspace = await Workspace.create('main');
  await workspace.writeFiles(PAGES);
});

afterEach(async () => {
  await workspace.remove();
});

describe('The changes on the board of this computer', () => {
  it('names the pages whose code changed since a commit, and only those', async () => {
    const { address, command } = await startPages();

    await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });

    await command.readLines('The board shows the build');

    const changes = await waitForChanges(address, 'uncommitted');

    expect(changes).toMatchObject({
      changedIds: ['web/cart'],
      problem: null,
      uncheckedIds: [],
    });

    const [storybook] = changes.storybooks;
    const index = await fetch(`${address}${storybook?.path ?? ''}/index.json`);

    expect(storybook?.prefix).toBe('web');
    expect(index.ok).toBe(true);
  });
});

describe('A page that somebody looked at', () => {
  it('has no mark when it looks the same in both builds', async () => {
    const { address, command } = await startPages();

    await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });
    await command.readLines('The board shows the build');

    const { changedIds, storybooks } = await waitForChanges(address, 'uncommitted');

    expect(changedIds).toStrictEqual(['web/cart']);

    const earlier = storybooks[0]?.path.slice(1) ?? '';

    await sendPage(address, { build: earlier, print: SAME_PRINT });
    await sendPage(address, { build: 'web', print: SAME_PRINT });

    await vi.waitFor(async () => {
      expect(await readChanges(address, 'uncommitted')).toMatchObject({ changedIds: [] });
    }, WAIT);
  });

  it('keeps its mark when it ran the changed code and nobody saw it before', async () => {
    const { address, command } = await startPages();

    await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });
    await command.readLines('The board shows the build');
    await waitForChanges(address, 'uncommitted');

    await waitForStep(address, async () => sendPage(address, { build: 'web', print: SAME_PRINT }));

    expect(await readChanges(address, 'uncommitted')).toMatchObject({ changedIds: ['web/cart'] });
  });

  it('keeps its mark when it shows another build than the one at its address', async () => {
    const { address, command } = await startPages();

    await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });
    await command.readLines('The board shows the build');

    const { storybooks } = await waitForChanges(address, 'uncommitted');
    const earlier = storybooks[0]?.path.slice(1) ?? '';
    const scripts = await readScripts(address, earlier);

    await waitForStep(address, async () => {
      await sendPage(address, { build: 'web', print: SAME_PRINT, scripts });
      await sendPage(address, { build: earlier, print: SAME_PRINT });
    });

    expect(await readChanges(address, 'uncommitted')).toMatchObject({ changedIds: ['web/cart'] });
  });
});

describe('The commits on the board of this computer', () => {
  it('builds a commit that the board never showed', async () => {
    await workspace.saveCommit();
    await workspace.runGit('switch', '--create', 'feat/help');
    await workspace.writeFiles({ 'apps/web/help.stories.js': NEW_HELP });

    const { address } = await startPages();
    const changes = await waitForChanges(address, 'branch');

    expect(changes).toMatchObject({ changedIds: ['web/help'], problem: null });
  });

  it('leaves the files without a commit out of the last commit', async () => {
    await workspace.saveCommit();
    await workspace.writeFiles({ 'apps/web/help.stories.js': NEW_HELP });

    const { address, command } = await startPages();

    await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });
    await command.readLines('The board shows the build');

    const changes = await waitForChanges(address, 'commit');

    expect(changes).toMatchObject({ changedIds: ['web/help'], problem: null });
  });

  it('compares with what the board showed at the last question', async () => {
    const { address, command } = await startPages();

    expect(await readScopes(address)).not.toContain('question');

    await writeFile(workspace.toPath(QUESTION_FILE), '');

    await workspace.writeFiles({ 'apps/web/help.stories.js': NEW_HELP });

    await command.readLines('The board shows the build');

    expect(await readScopes(address)).toContain('question');
    expect(await waitForChanges(address, 'question')).toMatchObject({ changedIds: ['web/help'] });
  });
});

describe('The requests of the board about changes', () => {
  it('has no scope of a visit before the second one', async () => {
    const { address } = await startPages();

    const visit = await fetch(`${address}/visits`, {
      body: JSON.stringify({ isOpen: true }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    });

    expect(visit.status).toBe(NO_CONTENT);
    expect(await readScopes(address)).toStrictEqual(['branch', 'uncommitted']);
  });

  it('answers no other page, and no unknown scope', async () => {
    const { address } = await startPages();

    const [other, unknown] = await Promise.all([
      fetch(`${address}/changes`, { headers: { origin: 'https://evil.example.com' } }),
      fetch(`${address}/changes/month`),
    ]);

    expect(other.status).toBe(FORBIDDEN);
    expect(unknown.status).toBe(NOT_FOUND);
  });
});
