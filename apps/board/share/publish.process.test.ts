import { once } from 'node:events';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { AccessEdge } from '#test/share/access-edge.fixture.ts';
import type { ServerStack } from '#test/share/server-stack.fixture.ts';
import type { CommandResult } from '#test/share/share-command.fixture.ts';

import { toLiveBoard } from '#server/live-board.ts';
import { toVersionPath } from '#server/version-path.ts';
import { PERSON_ID, SERVICE_TOKEN } from '#test/share/access-edge.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const BRANCH = 'feat/şirket-charts';
const LIVE_BOARD = toLiveBoard(PERSON_ID, BRANCH);

const UNPROCESSABLE_CONTENT = 422;
const SERVICE_UNAVAILABLE = 503;
const MAX_UPLOADS_AT_ONCE = 8;
const FILE_COUNT = 40;

const STORYBOOKS = ['app=./app-stories', 'admin=./admin-stories'];

let edge: AccessEdge;
let stack: ServerStack;
let workspace: Workspace;

function toArgs(...options: readonly string[]): string[] {
  return ['--server', edge.address, ...options, ...STORYBOOKS];
}

async function readStory(
  id: string | undefined,
  file: string,
  board = LIVE_BOARD,
): Promise<string> {
  return edge.readStory(`${toVersionPath(board, String(id))}/${file}`);
}

// Answers what the command prints, in one line and without a token.
async function readRefusal(run: () => Promise<CommandResult>): Promise<string> {
  const publishedBefore = edge.published.length;
  const { code, output } = await run();

  expect(code).toBe(1);
  expect(output).not.toContain(edge.personToken);
  expect(output.trimEnd().split('\n')).toHaveLength(1);
  expect(edge.published).toHaveLength(publishedBefore);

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
  workspace = await Workspace.create(BRANCH);
  edge.onUpload(undefined);

  await workspace.signIn(edge.address, edge.personToken);
  await workspace.build('app-stories', { 'assets/page.js': 'app' });
  await workspace.build('admin-stories', { 'assets/page.js': 'admin' });
});

afterEach(async () => {
  await workspace.remove();
});

it('publishes the Storybooks to the live board of the person and the branch, each under its prefix', async () => {
  const { code, output } = await workspace.run(toArgs());
  const id = edge.published.at(-1);

  expect(code).toBe(0);
  expect(output).toContain(`Published ${id} to ${LIVE_BOARD}`);
  expect(await readStory(id, 'app/assets/page.js')).toBe('app');
  expect(await readStory(id, 'admin/assets/page.js')).toBe('admin');

  expect(JSON.parse(await readStory(id, 'storybooks.json'))).toStrictEqual({
    prefixes: ['app', 'admin'],
  });
});

it('publishes each branch of a person to a board of its own, with the branch as its title', async () => {
  await workspace.run(toArgs());

  const first = edge.published.at(-1);

  await workspace.runGit('switch', '--orphan', 'feat/menu');
  await workspace.build('app-stories', { 'assets/page.js': 'app, menu' });
  await workspace.run(toArgs());

  const boards = await edge.listBoards();

  expect(await readStory(first, 'app/assets/page.js')).toBe('app');

  expect(
    await readStory(
      edge.published.at(-1),
      'app/assets/page.js',
      toLiveBoard(PERSON_ID, 'feat/menu'),
    ),
  ).toBe('app, menu');

  expect(boards).toContain(`"title":"${BRANCH}"`);
  expect(boards).toContain('"title":"feat/menu"');
});

// The logs of a server keep each address.
it('names the person and the branch in no address that it asks for', async () => {
  await workspace.run(toArgs());

  expect(edge.addresses.join('\n')).toContain(PERSON_ID);
  expect(decodeURIComponent(edge.addresses.join('\n'))).not.toMatch(/alice|@|charts/iu);
});

it('uploads only the files that the board misses', async () => {
  await workspace.run(toArgs());
  await workspace.build('admin-stories', { 'assets/page.js': 'admin, changed' });

  const uploadsBefore = edge.uploads.length;
  const { code } = await workspace.run(toArgs());

  expect(code).toBe(0);
  expect(edge.uploads).toHaveLength(uploadsBefore + 1);
  expect(await readStory(edge.published.at(-1), 'admin/assets/page.js')).toBe('admin, changed');
});

it('keeps the title of a live board that the person names', async () => {
  await workspace.run(toArgs('--board', LIVE_BOARD));

  expect(await edge.listBoards()).toContain(`"title":"${BRANCH}"`);
});

it('publishes for CI with a service token, and prints no part of it', async () => {
  await workspace.signOut();

  const board = 'branch:feature/share';
  const { code, output } = await workspace.run(toArgs('--board', board), SERVICE_TOKEN);

  expect(code).toBe(0);
  expect(await readStory(edge.published.at(-1), 'app/assets/page.js', board)).toBe('app');
  expect(output).not.toContain(SERVICE_TOKEN.CF_ACCESS_CLIENT_SECRET);
});

it('tells the board the commit that CI checked out', async () => {
  await workspace.signOut();
  await workspace.leaveBranch();
  await workspace.run(toArgs('--board', 'branch:feature/commit'), SERVICE_TOKEN);

  expect(await edge.listBoards()).toMatch(/"commit":"[\da-f]{40}"/u);
});

describe('refuses', () => {
  it('a person who is not signed in, and says how to sign in', async () => {
    await workspace.signOut();

    const output = await readRefusal(async () => workspace.run(toArgs()));

    expect(output).toContain(`cloudflared access login ${edge.address}`);
  });

  it.each([
    ['of another session', (): string => `${edge.personToken}x`],
    ['that is no token', (): string => 'no-token'],
  ])('a token %s, and says how to sign in', async (_title, createToken) => {
    const token = createToken();

    await workspace.signIn(edge.address, token);

    const output = await readRefusal(async () => workspace.run(toArgs()));

    expect(output).toContain(`cloudflared access login ${edge.address}`);
    expect(output).not.toContain(token);
  });

  it('a secret that no header can hold, and prints no part of it', async () => {
    const variables = { ...SERVICE_TOKEN, CF_ACCESS_CLIENT_SECRET: 'first-half\nsecond-half' };

    const output = await readRefusal(async () =>
      workspace.run(toArgs('--board', 'branch:main'), variables),
    );

    expect(output).toContain('CF_ACCESS_CLIENT_SECRET');
    expect(output).not.toMatch(/first-half|second-half/u);
  });

  it('a token with a line after it, and prints no part of it', async () => {
    await workspace.signIn(edge.address, `${edge.personToken}\nA new version is out`);

    const output = await readRefusal(async () => workspace.run(toArgs()));

    expect(output).toContain(`cloudflared access login ${edge.address}`);
  });

  it('a service token without the name of a board, also in the shell of a person', async () => {
    const output = await readRefusal(async () => workspace.run(toArgs(), SERVICE_TOKEN));

    expect(output).toContain('--board');
    expect(output).toContain('unset CF_ACCESS_CLIENT_ID CF_ACCESS_CLIENT_SECRET');
  });

  it('a person without a git branch', async () => {
    await workspace.leaveBranch();

    const output = await readRefusal(async () => workspace.run(toArgs()));

    expect(output).toContain('git branch');
  });

  it('the live board of another branch of the person', async () => {
    const board = toLiveBoard(PERSON_ID, 'feat/menu');
    const output = await readRefusal(async () => workspace.run(toArgs('--board', board)));

    expect(output).toContain('another branch');
  });

  it('the board of someone else', async () => {
    const output = await readRefusal(async () => workspace.run(toArgs('--board', 'live:bob')));

    expect(output).toContain('FORBIDDEN');
  });

  it('a folder without a built Storybook', async () => {
    const output = await readRefusal(async () =>
      workspace.run([...toArgs(), 'guides=./guides-stories']),
    );

    expect(output).toContain('guides-stories');
  });

  it('an address that sends the token in clear text', async () => {
    const output = await readRefusal(async () =>
      workspace.run(['--server', 'http://design.example.com', ...STORYBOOKS]),
    );

    expect(output).toContain('https');
  });

  it('a build that another one replaces during the upload', async () => {
    await workspace.build('app-stories', { 'assets/page.js': 'app, old build' });

    edge.onUpload(async () => {
      await workspace.build('app-stories', { 'assets/page.js': 'app, new build' });

      return undefined;
    });

    const output = await readRefusal(async () => workspace.run(toArgs()));

    expect(output).toContain('changed');
  });
});

describe('uploads', () => {
  it('try a file again after the server failed', async () => {
    let failures = 0;

    await workspace.build('app-stories', { 'assets/page.js': 'app, second try' });

    edge.onUpload(() => {
      failures += 1;

      return failures === 1 ? new Response(null, { status: SERVICE_UNAVAILABLE }) : undefined;
    });

    const { code } = await workspace.run(toArgs());

    expect(code).toBe(0);
    expect(await readStory(edge.published.at(-1), 'app/assets/page.js')).toBe('app, second try');
  });

  it('end after a limit, and publish nothing', async () => {
    await workspace.build('app-stories', { 'assets/page.js': 'app, never stored' });
    edge.onUpload(() => new Response(null, { status: SERVICE_UNAVAILABLE }));

    const publishedBefore = edge.published.length;
    const { code, output } = await workspace.run(toArgs());

    expect(code).toBe(1);
    expect(output).toContain(String(SERVICE_UNAVAILABLE));
    expect(edge.published).toHaveLength(publishedBefore);
  });

  it('go out a bounded number at once', async () => {
    const files = Object.fromEntries(
      Array.from({ length: FILE_COUNT }, (_file, index) => [
        `assets/${index}.js`,
        `bounded ${index}`,
      ]),
    );

    let open = 0;
    let highest = 0;

    await workspace.build('app-stories', files);

    // A request to the board holds each upload open, so the uploads that run together meet here.
    edge.onUpload(async () => {
      open += 1;
      highest = Math.max(highest, open);
      await edge.readStory('/');
      open -= 1;

      return undefined;
    });

    const { code } = await workspace.run(toArgs());

    expect(code).toBe(0);
    expect(highest).toBeGreaterThan(1);
    expect(highest).toBeLessThanOrEqual(MAX_UPLOADS_AT_ONCE);
  });
});

describe('watch', () => {
  it('publishes again each time a build ends', async () => {
    const command = workspace.watch(toArgs());

    expect(await command.readLine()).toContain('Published');

    await workspace.build('app-stories', { 'assets/page.js': 'app, rebuilt' });

    expect(await command.readLine()).toContain('Published');
    expect(await readStory(edge.published.at(-1), 'app/assets/page.js')).toBe('app, rebuilt');
  });

  it('drops the upload of a replaced build, and publishes the newest one after it', async () => {
    await workspace.run(toArgs());
    await workspace.build('app-stories', { 'assets/page.js': 'app, watched old build' });

    const publishedBefore = edge.published.length;

    let isReplaced = false;
    let open = 0;
    let highest = 0;

    // Each build changes one file, so two open uploads are two runs at once.
    edge.onUpload(async () => {
      open += 1;
      highest = Math.max(highest, open);

      if (!isReplaced) {
        isReplaced = true;

        await workspace.build('app-stories', {
          'assets/page.js': 'app, watched new build',
        });
      }

      open -= 1;

      return undefined;
    });

    const command = workspace.watch(toArgs());

    expect(await command.readLine()).toContain('changed');
    expect(await command.readLine()).toContain('Published');
    expect(highest).toBe(1);
    expect(edge.published).toHaveLength(publishedBefore + 1);

    expect(await readStory(edge.published.at(-1), 'app/assets/page.js')).toBe(
      'app, watched new build',
    );
  });

  it('ends the other uploads of a run that failed, so none is open at the next one', async () => {
    const { promise: isEnded, resolve: end } = Promise.withResolvers<boolean>();

    let uploadCount = 0;

    await workspace.build('app-stories', { 'one.js': 'fails', 'two.js': 'stays open' });

    edge.onUpload(async ({ signal }) => {
      uploadCount += 1;

      if (uploadCount === 1) {
        await once(signal, 'abort');
        end(true);
      }

      return new Response(null, { status: UNPROCESSABLE_CONTENT });
    });

    const command = workspace.watch(toArgs());

    expect(await command.readLine()).toContain(String(UNPROCESSABLE_CONTENT));
    expect(await isEnded).toBe(true);
  });

  it('goes on after a failure, such as a person who signs in late', async () => {
    await workspace.signOut();

    const command = workspace.watch(toArgs());

    expect(await command.readLine()).toContain('cloudflared access login');

    await workspace.signIn(edge.address, edge.personToken);
    await workspace.build('admin-stories', { 'assets/page.js': 'admin, signed in' });

    expect(await command.readLine()).toContain('Published');
  });
});

describe('watch, of a build that writes in place', () => {
  it('publishes the files that it writes during the upload', async () => {
    const command = workspace.watch(toArgs());

    expect(await command.readLine()).toContain('Published');

    let isWritten = false;

    edge.onUpload(async () => {
      if (!isWritten) {
        isWritten = true;
        await workspace.writeInPlace('app-stories', 'assets/page.js', 'app, written late');
      }

      return undefined;
    });

    await workspace.writeInPlace('app-stories', 'iframe.html', '<html>in place</html>');

    expect(await command.readLine()).toContain('changed');
    expect(await command.readLine()).toContain('Published');
    expect(await readStory(edge.published.at(-1), 'app/assets/page.js')).toBe('app, written late');
  });

  it('publishes the files that it writes after the upload', async () => {
    const command = workspace.watch(toArgs());

    expect(await command.readLine()).toContain('Published');

    await workspace.writeInPlace('app-stories', 'assets/page.js', 'app, written after');

    expect(await command.readLine()).toContain('Published');
    expect(await readStory(edge.published.at(-1), 'app/assets/page.js')).toBe('app, written after');
  });
});
