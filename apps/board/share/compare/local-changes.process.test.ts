import { writeFile } from 'node:fs/promises';
import { env } from 'node:process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

let workspace: Workspace;

// Its title comes long after the end of its load.
function writeSlowPage(title: string): string {
  return `setTimeout(() => { document.body.append('${title}'); }, 1500);\nexport const show = () => '';`;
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

// It starts a browser, so it runs only in CI.
describe.runIf(env['CI'] !== undefined)('The changes on the board of this computer', () => {
  it('names the pages that look different since a commit, and only those', async () => {
    const { address, command } = await startPages();

    await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });

    await command.readLines('The board shows the build');

    const changes = await waitForChanges(address, 'uncommitted');

    expect(changes).toMatchObject({
      changedIds: ['web/cart'],
      checkedCount: 2,
      problem: null,
      stateCount: 2,
    });

    const [storybook] = changes.storybooks;
    const index = await fetch(`${address}${storybook?.path ?? ''}/index.json`);

    expect(storybook?.prefix).toBe('web');
    expect(index.ok).toBe(true);
  });

  it('waits for a page that stays empty for a while', async () => {
    await workspace.writeFiles({ 'apps/web/help.stories.js': writeSlowPage('Help') });

    const { address, command } = await startPages();

    await workspace.writeFiles({ 'apps/web/help.stories.js': writeSlowPage('Help and answers') });
    await command.readLines('The board shows the build');

    expect(await waitForChanges(address, 'uncommitted')).toMatchObject({
      changedIds: ['web/help'],
    });
  });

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
