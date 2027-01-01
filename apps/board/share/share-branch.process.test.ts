import { readdir } from 'node:fs/promises';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';

import { toLiveBoard } from '#server/live-board.ts';
import { PERSON_ID } from '#test/share/access-edge.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const BRANCH = 'feat/new-charts';
const OTHER_BRANCH = 'feat/new-menu';

const SERVICE_UNAVAILABLE = 503;

const { close, edge } = await startServerStack();

let workspace: Workspace;

function toBoardAddress(branch: string): string {
  return `${edge.address}/?board=${encodeURIComponent(toLiveBoard(PERSON_ID, branch))}`;
}

async function readPublishedPage(app: string, branch = BRANCH): Promise<string> {
  const board = encodeURIComponent(toLiveBoard(PERSON_ID, branch));

  return edge.readStory(`/boards/${board}/versions/${edge.published.at(-1)}/${app}/page.js`);
}

afterAll(close);

beforeEach(async () => {
  edge.onUpload(undefined);
  workspace = await Workspace.create(BRANCH);

  await workspace.signIn(edge.address, edge.personToken);
  await workspace.addApp('web', 'web, first');
  await workspace.addApp('admin', 'admin, first');
});

afterEach(async () => {
  await workspace.remove();
});

it('builds each app, publishes them to the board of the branch, and prints its address', async () => {
  const command = await workspace.startSharing(edge.address, ['web', 'admin']);
  const output = await command.readLines('Published');

  expect(output).toContain(BRANCH);
  expect(output).toContain(toBoardAddress(BRANCH));
  expect(await readPublishedPage('web')).toBe('web, first');
  expect(await readPublishedPage('admin')).toBe('admin, first');
});

it('publishes the build that the board on this computer already has', async () => {
  const board = await workspace.startBoard(['web']);

  await board.readLines('The board shows');

  const command = await workspace.startSharing(edge.address, ['web']);

  expect(await command.readLines('Published')).not.toContain('Building');
  expect(await readPublishedPage('web')).toBe('web, first');
});

it('builds only the app that changed, once for the saves of a moment, and publishes again', async () => {
  const command = await workspace.startSharing(edge.address, ['web', 'admin'], ['.', ':!*.md']);

  const firstOutput = await command.readLines('Published');

  await workspace.savePage('web', 'web, second');
  await workspace.savePage('web', 'web, third');

  const output = await command.readLines('Published');

  expect(await readPublishedPage('web')).toBe('web, third');
  expect(await readPublishedPage('admin')).toBe('admin, first');
  expect(firstOutput).toContain('Building admin.');
  expect(output.match(/Building .*/gu)).toStrictEqual(['Building web.']);

  // Neither a commit nor a file outside of the sources is a change of the app.
  await workspace.saveCommit();
  await workspace.writeFiles({ 'apps/web/README.md': 'New' });
  await workspace.savePage('admin', 'admin, second');

  const lastOutput = await command.readLines('Published');

  expect(lastOutput.match(/Building .*/gu)).toStrictEqual(['Building admin.']);
});

it('builds again after a change anywhere in the repository when nothing names the sources', async () => {
  const command = await workspace.startSharing(edge.address, ['web']);

  await command.readLines('Published');
  await workspace.writeFiles({ 'packages/theme/theme.css': 'body {}' });

  expect(await command.readLines('Building')).toContain('Building web.');
});

it('publishes again after a change of the settings that the board shows, without a build', async () => {
  const command = await workspace.startSharing(edge.address, ['web']);

  await command.readLines('Published');

  const storybooks = [{ app: 'apps/web', prefix: 'web' }];

  await workspace.writeFiles({
    'soba.config.json': JSON.stringify({ locales: ['de'], storybooks }),
  });

  expect(await command.readLines('Published')).toContain('1 new files');

  const board = encodeURIComponent(toLiveBoard(PERSON_ID, BRANCH));

  const settings = await edge.readStory(
    `/boards/${board}/versions/${edge.published.at(-1)}/soba.config.json`,
  );

  expect(JSON.parse(settings)).toMatchObject({ locales: ['de'] });
});

it('goes on after a build that fails', async () => {
  const command = await workspace.startSharing(edge.address, ['web']);

  await command.readLines('Published');

  const publishedBefore = edge.published.length;

  await workspace.savePage('web', 'broken');
  await command.readLines('Your next save tries again.');

  expect(edge.published).toHaveLength(publishedBefore);

  await workspace.savePage('web', 'web, repaired');
  await command.readLines('Published');

  expect(await readPublishedPage('web')).toBe('web, repaired');
});

it('follows the worktree to another branch, and leaves the first board as it is', async () => {
  const command = await workspace.startSharing(edge.address, ['web']);

  await command.readLines('Published');

  const first = edge.published.at(-1);

  await workspace.runGit('switch', '--orphan', OTHER_BRANCH);
  await workspace.savePage('web', 'web, menu');

  const output = await command.readLines('Published');

  expect(output).toContain(toBoardAddress(OTHER_BRANCH));
  expect(await readPublishedPage('web', OTHER_BRANCH)).toBe('web, menu');
  expect(edge.published.at(-1)).not.toBe(first);
});

it('publishes a build to the board of its own branch, also when the person switches meanwhile', async () => {
  await workspace.switchDuringSignIn(edge.address, edge.personToken, OTHER_BRANCH);

  const command = await workspace.startSharing(edge.address, ['web']);
  const output = await command.readLines('Published');

  expect(output).toContain(toBoardAddress(BRANCH));
  expect(await readPublishedPage('web')).toBe('web, first');
});

// A person can build in the folder of the app at the same moment.
it('builds outside the folder of the app', async () => {
  const command = await workspace.startSharing(edge.address, ['web']);

  await command.readLines('Published');

  expect(await readdir(workspace.toAppFolder('web'))).not.toContain('storybook-static');
});

it('publishes by itself once the server answers again', async () => {
  let isDown = true;

  edge.onUpload(() => (isDown ? new Response(null, { status: SERVICE_UNAVAILABLE }) : undefined));

  await workspace.savePage('web', 'web, sent late');

  const command = await workspace.startSharing(edge.address, ['web']);

  await command.readLines('Trying again');
  isDown = false;
  await command.readLines('Published');

  expect(await readPublishedPage('web')).toBe('web, sent late');
});

it('ends its build and removes its files when somebody stops it', async () => {
  await workspace.savePage('web', 'endless');

  const command = await workspace.startSharing(edge.address, ['web']);
  const pid = await vi.waitFor(async () => workspace.readBuildPid(), { timeout: 5000 });

  expect(await workspace.listUnfinishedBuilds('web')).toHaveLength(1);

  await command.stop();

  expect(() => process.kill(pid, 0)).toThrow('ESRCH');
  expect(await workspace.listUnfinishedBuilds('web')).toStrictEqual([]);
});

it('starts the sign-in of a person who is not signed in, and prints no token', async () => {
  await workspace.signInOnLogin(edge.address, edge.personToken);

  const command = await workspace.startSharing(edge.address, ['web']);
  const output = await command.readLines('Published');

  expect(output).toContain(toBoardAddress(BRANCH));
  expect(output).not.toContain(edge.personToken);
});

it('ends when the sign-in fails', async () => {
  await workspace.signOut();

  const command = await workspace.startSharing(edge.address, ['web']);

  expect(await command.readLines('sign')).toContain('not signed in');
  expect(await command.readLines('ended')).toContain('The command ended.');
});

it('builds nothing with the service token of CI, which has no live board', async () => {
  const command = await workspace.startSharingAsCi(edge.address, ['web']);
  const output = await command.readLines('This command runs as CI');

  expect(output).toContain('unset CF_ACCESS_CLIENT_ID CF_ACCESS_CLIENT_SECRET');
  expect(output).not.toContain('Building');
  expect(await command.readLines('ended')).toBe('The command ended.');
});
