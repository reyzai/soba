import { symlink } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';

import type { AccessEdge } from '#test/share/access-edge.fixture.ts';
import type { ServerStack } from '#test/share/server-stack.fixture.ts';

import { toVersionPath } from '#server/version-path.ts';
import { SERVICE_TOKEN } from '#test/share/access-edge.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const BOARD = 'branch:feat/cart';

// The packages of a real Storybook.
const PACKAGES = path.resolve(import.meta.dirname, '../../../examples/night-train/node_modules');

let edge: AccessEdge;
let stack: ServerStack;
let workspace: Workspace;

async function readPublished(file: string): Promise<string> {
  const version = toVersionPath(BOARD, String(edge.published.at(-1)));

  return edge.readStory(`${version}/web/${file}`);
}

const SCRIPT = /iframe-[\w-]+\.js/u;

// The script that runs before each story. The page loads it over a short one.
async function readPreview(): Promise<string> {
  const page = await readPublished('iframe.html');
  const first = await readPublished(`assets/${SCRIPT.exec(page)?.[0]}`);

  return readPublished(`assets/${SCRIPT.exec(first)?.[0]}`);
}

async function publish(addons: string, story: string): Promise<string> {
  await workspace.writeFiles({
    '.gitignore': 'bin\nnode_modules\ntmp\n',
    'apps/web/.storybook/main.ts': `export default {
      addons: ${addons},
      framework: '@storybook/react-vite',
      stories: ['../*.stories.js'],
    };`,
    'apps/web/cart.stories.js': story,
    'apps/web/messages/en.json': '{ "title": "Your cart" }',
    'apps/web/package.json': '{ "type": "module" }',
    'soba.config.json': JSON.stringify({ storybooks: [{ app: 'apps/web', prefix: 'web' }] }),
  });

  await symlink(PACKAGES, workspace.toPath('apps/web/node_modules'));
  await workspace.saveCommit();

  const { output } = await workspace.runSoba(
    ['publish', '--server', edge.address, '--board', BOARD],
    SERVICE_TOKEN,
  );

  return output;
}

beforeAll(async () => {
  stack = await startServerStack();
  ({ edge } = stack);
});

afterAll(async () => {
  await stack.close();
});

beforeEach(async () => {
  workspace = await Workspace.create('feat/cart');
});

afterEach(async () => {
  await workspace.remove();
});

it('connects a Storybook that knows nothing of Soba to the board', async () => {
  const output = await publish(
    '[]',
    "export default { title: 'Cart' }; export const Empty = { render: () => 'No lamps' };",
  );

  expect(output).toContain('Published');
  expect(await readPreview()).toContain('page-opened');
});

it('takes the place of the addon in the project, with its options and its marks', async () => {
  const output = await publish(
    `[{
        name: '@reyzai/soba-bridge',
        options: { catalogs: [{ files: { en: '../messages/en.json' }, name: 'web' }] },
      }]`,
    `import { markText } from '@reyzai/soba-bridge/mark-text';
      export default { title: 'Cart' };
      export const Empty = { render: () => markText(toPagesOrigin('http://localhost'), { catalog: 'web', key: 'title' }) };`,
  );

  expect(output).toContain('Published');
  expect(await readPreview()).toContain('page-opened');
  expect(await readPublished('texts.json')).toContain('Your cart');
});
