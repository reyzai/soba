import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';

import type { AccessEdge } from '#test/share/access-edge.fixture.ts';
import type { ServerStack } from '#test/share/server-stack.fixture.ts';

import { toVersionPath } from '#server/version-path.ts';
import { SERVICE_TOKEN } from '#test/share/access-edge.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const BOARD = 'branch:feat/cart';

const NPM = [
  'echo "$2 in $PWD, key: $CF_ACCESS_CLIENT_ID, registry: $npm_config_registry." >> "$HOME/installs"',
  '[ ! -f "$HOME/no-registry" ] || exit 1',
  'mkdir -p "$4/node_modules/@reyzai/soba/commands"',
  `echo 'console.log(...process.argv.slice(2), "as", process.env.CF_ACCESS_CLIENT_ID)' > "$4/node_modules/@reyzai/soba/commands/soba.js"`,
].join('\n');

let edge: AccessEdge;
let stack: ServerStack;
let workspace: Workspace;

beforeAll(async () => {
  stack = await startServerStack();
  ({ edge } = stack);
});

afterAll(async () => {
  await stack.close();
});

beforeEach(async () => {
  workspace = await Workspace.create('feat/cart');
  edge.otherVersion = undefined;

  await workspace.addApp('web', 'web, first');

  await workspace.writeFiles({
    'soba.config.json': JSON.stringify({
      server: { address: edge.address },
      storybooks: [{ app: 'apps/web', prefix: 'web' }],
    }),
  });

  await workspace.writeFiles({ 'tmp/home/.npmrc': '' });
  await workspace.saveCommit();

  // Npm, which would bring the package from the registry. It notes where it works and what it sees.
  await workspace.writeProgram('bin/npm', NPM);
});

afterEach(async () => {
  await workspace.remove();
});

it('runs a command with the version of the server, for CI and with the same arguments', async () => {
  edge.otherVersion = '9.1.0';

  const { code, output } = await workspace.runSoba(['publish', '--board', BOARD], SERVICE_TOKEN);

  expect(output).toBe(
    `publish --board ${BOARD} as ${SERVICE_TOKEN.CF_ACCESS_CLIENT_ID}\nThe server has Soba 9.1.0, so this command runs with it.\n`,
  );

  expect(code).toBe(0);
});

it('installs a version once, outside the project and without its settings or a key', async () => {
  edge.otherVersion = '9.1.0';

  const variables = { ...SERVICE_TOKEN, npm_config_registry: 'http://localhost:1' };

  await workspace.runSoba(['publish', '--board', BOARD], variables);
  await workspace.runSoba(['publish', '--board', BOARD], variables);

  const installs = await readFile(workspace.toPath('tmp/home/installs'), 'utf-8');

  expect(installs).toMatch(
    /^@reyzai\/soba@9\.1\.0 in \S+\/tmp\/home\/\.cache\/soba\/releases\/unfinished-\w+, key: , registry: \.\n$/u,
  );
});

it('goes on with its own version when npm does not bring the other one', async () => {
  edge.otherVersion = '9.1.0';

  await workspace.writeFiles({ 'tmp/home/no-registry': '' });

  const { code, output } = await workspace.runSoba(['publish', '--board', BOARD], SERVICE_TOKEN);

  expect(output).toMatch(/Going on with Soba [\d.]+\.\n[^]*Published/u);
  expect(code).toBe(0);
});

it('finds the server of a project with a setting that only the newer version knows', async () => {
  edge.otherVersion = '9.1.0';

  await workspace.writeFiles({
    'soba.config.json': JSON.stringify({
      server: { address: edge.address },
      storybooks: [{ app: 'apps/web', prefix: 'web' }],
      weather: 'snow',
    }),
  });

  const { output } = await workspace.runSoba(['delete', '--board', BOARD], SERVICE_TOKEN);

  expect(output).toContain(`delete --board ${BOARD} as`);
});

it.each([
  ['of the same version', undefined],
  ['that needs the addon in the project', '0.5.0'],
  ['that names no version', '9.1.0 --registry=http://localhost'],
])('keeps its own version for a server %s', async (_case, version) => {
  edge.otherVersion = version;

  const { output } = await workspace.runSoba(['publish', '--board', BOARD], SERVICE_TOKEN);

  expect(output).not.toContain('The server has');
  expect(output).toMatch(/^Building web\.\nPublished \w+/u);
});

it('builds the Storybooks of the project with the addon of Soba, and hides its keys from them', async () => {
  await workspace.savePage('web', 'variables');
  await workspace.runSoba(['publish', '--board', BOARD], SERVICE_TOKEN);

  const version = toVersionPath(BOARD, String(edge.published.at(-1)));
  const page = await edge.readStory(`${version}/web/page.js`);

  expect(page).toMatch(/^options: --import=file:\S+register\.ts, key: \.$/u);
});
