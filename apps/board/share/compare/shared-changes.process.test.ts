import type { z } from 'zod';

import { writeFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SeenPage } from '#server/page-uses.ts';
import type { ScopeStart, VersionChanges } from '#server/version-changes.ts';
import type { WatchingCommand } from '#test/share/share-command.fixture.ts';

import { toLiveBoard } from '#server/live-board.ts';
import { SCOPE_STARTS, VERSION_CHANGES } from '#server/version-changes.ts';
import { PERSON_ID } from '#test/share/access-edge.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const DONE = 'The board shows what changed.';
const NO_CONTENT = 204;
const PRINT_LENGTH = 64;
const QUESTION_FILE = 'node_modules/.cache/soba/question';

const PAGES = {
  'apps/web/button.js': "export const Button = () => '<button>Buy</button>';",
  'apps/web/cart.stories.js':
    "import { Button } from './button.js';\nexport const show = () => '<h1>Cart</h1>' + Button();",
  'apps/web/help.stories.js': "export const show = () => '<h1>Help</h1>';",
};

const NEW_BUTTON = "export const Button = () => '<button>Pay now</button>';";
const NEW_HELP = "export const show = () => '<h1>Help and answers</h1>';";
const NEWEST_HELP = "export const show = () => '<h1>Ask us</h1>';";

const SHARE_CACHE = 'node_modules/.cache/soba-share';
const FAILED = 'The board does not show all changes.';

const { close, edge } = await startServerStack();

// The server keeps the boards of all tests, so each test has a branch of its own.
let branch = '';
let branchCount = 0;
let workspace: Workspace;

function findShown(): string {
  return edge.published.at(-1) ?? '';
}

async function readVersion<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
): Promise<z.infer<Schema>> {
  const board = encodeURIComponent(toLiveBoard(PERSON_ID, branch));

  const response = await fetch(`${edge.address}/api/boards/${board}/versions/${path}`, {
    headers: { 'cf-access-token': edge.personToken },
  });

  return schema.parse(await response.json());
}

// What the board knows about the whole branch.
async function readBranchChanges(): Promise<VersionChanges> {
  const shown = findShown();
  const { starts } = await readVersion(`${shown}/starts`, SCOPE_STARTS);
  const before = starts.find(({ scope }) => scope === 'branch')?.before ?? '';

  return readVersion(`${shown}/changes?since=${before}`, VERSION_CHANGES);
}

async function readChangedIds(scope: ScopeStart['scope']): Promise<readonly string[] | null> {
  const shown = findShown();
  const { starts } = await readVersion(`${shown}/starts`, SCOPE_STARTS);
  const start = starts.find((other) => other.scope === scope);

  if (start === undefined) {
    throw new Error(`The board has no start of ${scope}.`);
  }

  const { changedIds } = await readVersion(
    `${start.now ?? shown}/changes?since=${start.before}`,
    VERSION_CHANGES,
  );

  return changedIds;
}

// Shares the pages, and then with another button.
async function publishNewButton(): Promise<WatchingCommand> {
  const command = await workspace.startSharingPages(edge.address, 'web');

  await command.readLines(DONE);
  await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });
  await command.readLines(DONE);

  return command;
}

afterAll(close);

beforeEach(async () => {
  branchCount += 1;
  branch = `feat/help-${String(branchCount)}`;
  workspace = await Workspace.create('main');
  await workspace.signIn(edge.address, edge.personToken);
  await workspace.writeFiles(PAGES);
  await workspace.saveCommit();
  await workspace.runGit('switch', '--create', branch);
});

afterEach(async () => {
  await workspace.remove();
});

describe('The changes on the board of a team', () => {
  it('names the pages whose code changed since each commit', async () => {
    await workspace.writeFiles({ 'apps/web/help.stories.js': NEW_HELP });

    const command = await workspace.startSharingPages(edge.address, 'web');

    await command.readLines(DONE);

    expect(await readChangedIds('uncommitted')).toStrictEqual([]);
    expect(await readChangedIds('commit')).toStrictEqual(['web/help']);
    expect(await readChangedIds('branch')).toStrictEqual(['web/help']);

    await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });
    await command.readLines(DONE);

    expect(await readChangedIds('uncommitted')).toStrictEqual(['web/cart']);
    expect(await readChangedIds('commit')).toStrictEqual(['web/help']);
    expect(await readChangedIds('branch')).toHaveLength(2);
  });

  it('follows a commit that changes no page', async () => {
    const command = await publishNewButton();

    await workspace.saveCommit();
    await command.readLines(DONE);

    expect(await readChangedIds('uncommitted')).toStrictEqual([]);
    expect(await readChangedIds('commit')).toStrictEqual(['web/cart']);
  });

  it('compares with what the board showed at the last question and at an earlier visit', async () => {
    const command = await workspace.startSharingPages(edge.address, 'web');

    await command.readLines(DONE);

    const visited = findShown();

    await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });
    await command.readLines(DONE);
    await workspace.writeFiles({ 'node_modules/.cache/soba/.gitignore': '*' });
    await writeFile(workspace.toPath(QUESTION_FILE), '');
    await workspace.writeFiles({ 'apps/web/help.stories.js': NEWEST_HELP });
    await command.readLines(DONE);

    expect(await readChangedIds('question')).toStrictEqual(['web/help']);

    const { changedIds } = await readVersion(
      `${findShown()}/changes?since=${visited}`,
      VERSION_CHANGES,
    );

    expect(changedIds?.toSorted()).toStrictEqual(['web/cart', 'web/help']);
  });

  it('gives a page the look of an earlier version again', async () => {
    const command = await publishNewButton();

    await workspace.writeFiles({
      'apps/web/button.js': PAGES['apps/web/button.js'],
      'apps/web/help.stories.js': NEW_HELP,
    });

    await command.readLines(DONE);

    await vi.waitFor(async () => {
      expect(await readChangedIds('uncommitted')).toStrictEqual(['web/help']);
    });
  });
});

// The cart, as a board tells it after somebody looked at it.
function toCartPage(build: string): SeenPage {
  return {
    build,
    classes: [],
    functions: [],
    id: 'web/cart',
    print: 'a'.repeat(PRINT_LENGTH),
    scripts: [],
    view: '1440 900',
  };
}

it('takes the mark from a page that looks the same in both versions', async () => {
  const command = await workspace.startSharingPages(edge.address, 'web');

  await command.readLines(DONE);

  const before = findShown();

  await workspace.writeFiles({ 'apps/web/button.js': NEW_BUTTON });
  await command.readLines(DONE);

  expect(await readChangedIds('uncommitted')).toStrictEqual(['web/cart']);

  const board = encodeURIComponent(toLiveBoard(PERSON_ID, branch));

  const { status } = await edge.sendFromPage(`/api/boards/${board}/page-uses`, {
    body: { pages: [toCartPage(before), toCartPage(findShown())] },
    method: 'POST',
  });

  expect(status).toBe(NO_CONTENT);
  expect(await readChangedIds('uncommitted')).toStrictEqual([]);
});

it('tells the board that the comparison failed', async () => {
  const command = await workspace.startSharingPages(edge.address, 'web');

  await command.readLines(DONE);

  const builds = await workspace.listKeptBuilds('web', SHARE_CACHE);

  await workspace.writeFiles(
    Object.fromEntries(builds.map((build) => [`${SHARE_CACHE}/web/${build}/index.json`, 'broken'])),
  );

  await workspace.writeFiles({ 'apps/web/help.stories.js': NEW_HELP });
  await command.readLines(FAILED);

  await vi.waitFor(async () => {
    expect(await readBranchChanges()).toMatchObject({
      changedIds: null,
      comparison: { status: 'failed' },
    });
  });
});
