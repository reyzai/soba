import type { z } from 'zod';

import { writeFile } from 'node:fs/promises';
import { env } from 'node:process';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ScopeStart } from '#server/version-changes.ts';
import type { WatchingCommand } from '#test/share/share-command.fixture.ts';

import { toLiveBoard } from '#server/live-board.ts';
import { SCOPE_STARTS, VERSION_CHANGES } from '#server/version-changes.ts';
import { PERSON_ID } from '#test/share/access-edge.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const BRANCH = 'feat/help';
const DONE = 'The board shows what changed.';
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

const { close, edge } = await startServerStack();

let workspace: Workspace;

function findShown(): string {
  return edge.published.at(-1) ?? '';
}

async function readVersion<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
): Promise<z.infer<Schema>> {
  const board = encodeURIComponent(toLiveBoard(PERSON_ID, BRANCH));

  const response = await fetch(`${edge.address}/api/boards/${board}/versions/${path}`, {
    headers: { 'cf-access-token': edge.personToken },
  });

  return schema.parse(await response.json());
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
  workspace = await Workspace.create('main');
  await workspace.signIn(edge.address, edge.personToken);
  await workspace.writeFiles(PAGES);
  await workspace.saveCommit();
  await workspace.runGit('switch', '--create', BRANCH);
});

afterEach(async () => {
  await workspace.remove();
});

// It starts a browser, so it runs only in CI.
describe.runIf(env['CI'] !== undefined)('The changes on the board of a team', () => {
  it('names the pages that look different since each commit', async () => {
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
