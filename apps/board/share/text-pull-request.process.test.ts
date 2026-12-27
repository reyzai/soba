import { symlink } from 'node:fs/promises';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { NewText } from '#test/share/board-page.fixture.ts';
import type { PullRequest } from '#test/share/github.fixture.ts';
import type { CommandResult } from '#test/share/share-command.fixture.ts';

import { SERVICE_TOKEN } from '#test/share/access-edge.fixture.ts';
import { publishTexts, readTexts } from '#test/share/board-page.fixture.ts';
import { readPullRequests, writePullRequests } from '#test/share/github.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const EN = 'apps/web/messages/en.json';
const TR = 'apps/web/messages/tr.json';

// The files of a person have a layout of their own, and the command keeps it.
const ENGLISH = '{\n  "invite":   "Invite",\n  "leave": "Leave", "secret": { "part": "Part" }\n}\n';
const TURKISH = '{\n  "invite": "Davet et",\n  "leave": "Ayrıl"\n}\n';

// The only board that publishes texts.
const BOARD = 'branch:main';
const BOARD_PATH = `/api/boards/${encodeURIComponent(BOARD)}`;

const INSTALL = ['install-packages', '--frozen'];

const TEXTS_BRANCH = 'origin/soba/texts';

const LONG_TEXT_LENGTH = 4000;

// JSON writes this character with six, so together these texts are longer than a body may be.
const LONG_TEXT = '\u0001'.repeat(LONG_TEXT_LENGTH);
const LONG_MESSAGE_COUNT = 45;

const { close, edge } = await startServerStack();

let workspace: Workspace;

type Messages = Readonly<Record<string, Readonly<Record<string, string>>>>;

const MESSAGES = {
  invite: { en: 'Invite', tr: 'Davet et' },
  leave: { en: 'Leave', tr: 'Ayrıl' },
} satisfies Messages;

function toCatalogMessages(messages: Messages): object {
  return Object.fromEntries(
    Object.entries(messages).map(([key, message]) => [
      key,
      {
        places: 1,
        texts: Object.fromEntries(
          Object.entries(message).map(([locale, text]) => [
            locale,
            [{ form: null, path: [key], placeholders: [], text }],
          ]),
        ),
      },
    ]),
  );
}

// Publishes a version of the board, with the messages that its Storybook holds.
async function publishVersion(
  files: Readonly<Record<string, string>>,
  messages: Messages = MESSAGES,
): Promise<void> {
  const catalog = { files, messages: toCatalogMessages(messages), reserved: ['{', '}'] };

  await workspace.build('web-stories', { 'texts.json': JSON.stringify({ 'apps/web': catalog }) });

  await workspace.run(
    ['--server', edge.address, '--board', BOARD, 'web=./web-stories'],
    SERVICE_TOKEN,
  );
}

async function publish(...texts: readonly NewText[]): Promise<void> {
  await publishTexts(edge, BOARD, texts);
}

async function run(install: readonly string[] = INSTALL): Promise<CommandResult> {
  const result = await workspace.runTexts({ address: edge.address, board: BOARD, install });

  await workspace.runGit('fetch', '--prune', 'origin');

  return result;
}

async function runWithoutGitHub(): Promise<CommandResult> {
  const variables = await workspace.leaveOnlyGit();

  return workspace.runTexts({ address: edge.address, board: BOARD, install: [] }, variables);
}

async function listPullRequests(): Promise<PullRequest[]> {
  return readPullRequests(workspace.toPath('github.json'));
}

async function readBranchFile(file: string, branch = TEXTS_BRANCH): Promise<string> {
  return workspace.runGit('show', `${branch}:${file}`);
}

// Another person changes a file on a branch of the remote.
async function pushCommit(branch: string, file: string, content: string): Promise<void> {
  await workspace.runGit('worktree', 'add', '--detach', 'other', `origin/${branch}`);
  await workspace.writeFiles({ [`other/${file}`]: content });
  await workspace.runGit('-C', 'other', 'commit', '--all', '--no-verify', '--message', 'Other');
  await workspace.runGit('-C', 'other', 'push', 'origin', `HEAD:refs/heads/${branch}`);
  await workspace.runGit('worktree', 'remove', '--force', 'other');
}

async function expectNothingLeft(): Promise<void> {
  const worktrees = await workspace.runGit('worktree', 'list');

  expect(worktrees.trimEnd().split('\n')).toHaveLength(1);
  expect(await workspace.listOutputFolders()).toStrictEqual([]);
}

afterAll(close);

beforeEach(async () => {
  workspace = await Workspace.create('main');

  await workspace.signIn(edge.address, edge.personToken);
  await workspace.writeProgram('bin/install-packages', 'echo "$@" > installed.txt');

  await workspace.writeProgram(
    'bin/gh',
    `exec node "${import.meta.dirname}/../test/share/github.fixture.ts" "${workspace.toPath('github.json')}" "$@"`,
  );

  await workspace.writeFiles({
    '.gitignore': '/bin\n/github.json\n/installed.txt\n/other\n/remote.git\n/tmp\n/web-stories*\n',
    [EN]: ENGLISH,
    [TR]: TURKISH,
    'package.json': '{ "invite": "Invite" }\n',
  });

  await writePullRequests(workspace.toPath('github.json'), []);
  await workspace.runGit('config', 'user.name', 'Alice Example');
  await workspace.runGit('config', 'user.email', 'alice@example.com');
  await workspace.runGit('config', 'commit.gpgsign', 'false');
  await workspace.runGit('init', '--bare', '--initial-branch', 'main', 'remote.git');
  await workspace.runGit('remote', 'add', 'origin', workspace.toPath('remote.git'));
  await workspace.runGit('add', '.');
  await workspace.runGit('commit', '--message', 'Start');
  await workspace.runGit('push', 'origin', 'main');
  await publishVersion({ en: EN, tr: TR });
});

afterEach(async () => {
  await fetch(`${edge.address}${BOARD_PATH}`, {
    headers: {
      'cf-access-client-id': SERVICE_TOKEN.CF_ACCESS_CLIENT_ID,
      'cf-access-client-secret': SERVICE_TOKEN.CF_ACCESS_CLIENT_SECRET,
    },
    method: 'DELETE',
  });

  await workspace.remove();
});

it('opens a pull request with the published texts alone, in the name of the person', async () => {
  await publish({ key: 'invite', texts: { en: 'Ask "a" person', tr: 'Çağır' } });

  const { code, output } = await run();
  const [pullRequest] = await listPullRequests();

  expect(code).toBe(0);
  expect(output).toContain(pullRequest?.url);
  expect(output).not.toContain(edge.personToken);
  expect(pullRequest).toMatchObject({ base: 'main', head: 'soba/texts' });
  // The name of the person who wrote the text.
  expect(pullRequest?.body).toContain('`alice`');

  expect(await readBranchFile(EN)).toBe(
    ENGLISH.replace('"Invite"', String.raw`"Ask \"a\" person"`),
  );

  expect(await readBranchFile(TR)).toBe(TURKISH.replace('Davet et', 'Çağır'));

  expect(await workspace.runGit('log', '--format=%an %s', `main..${TEXTS_BRANCH}`)).toBe(
    'Alice Example fix(i18n): take the new texts\n',
  );

  await expectNothingLeft();
});

it('installs nothing when the settings name no command for it', async () => {
  await publish({ key: 'invite', texts: { en: 'Ask' } });

  const { code, output } = await run([]);

  expect(code).toBe(0);
  expect(output).not.toContain('Installing the packages');
  expect(await readBranchFile(EN)).toContain('"Ask"');
});

describe('without the program of GitHub', () => {
  it('leaves the texts on a branch, and says how to go on', async () => {
    await publish({ key: 'invite', texts: { en: 'Ask' } });

    const { code, output } = await runWithoutGitHub();

    await workspace.runGit('fetch', 'origin');

    expect(code).toBe(0);

    expect(output).toContain(
      'New texts on the branch soba/texts: 1. Open a pull request into main for it.',
    );

    expect(await readBranchFile(EN)).toContain('"Ask"');
    expect(await listPullRequests()).toStrictEqual([]);

    expect(await readTexts(edge, BOARD)).toMatchObject([{ publication: { pullRequest: null } }]);
  });

  it('keeps an earlier branch that nobody merged', async () => {
    await workspace.runGit('push', 'origin', 'main:refs/heads/soba/texts');
    await pushCommit('soba/texts', EN, ENGLISH.replace('"Invite"', '"Ask a person"'));
    await publish({ key: 'invite', texts: { en: 'Ask' } });

    const { code, output } = await runWithoutGitHub();

    expect(code).toBe(1);
    expect(output).toContain('Merge it, or delete it, and run the command again.');
    expect(await readBranchFile(EN)).toContain('"Ask a person"');
  });
});

it('names the languages that keep the old text', async () => {
  await publish({ key: 'invite', texts: { en: 'Ask' } });
  await run();

  const [pullRequest] = await listPullRequests();

  expect(pullRequest?.body).toContain('new in `en.json`, the old text in `tr.json`');
});

it('leaves the branch and the unsaved work of the person as they are', async () => {
  await workspace.runGit('switch', '--create', 'feat/mine');
  await workspace.writeFiles({ [EN]: '{ "invite": "Half done' });
  await publish({ key: 'invite', texts: { en: 'Ask' } });

  const { code } = await run();

  expect(code).toBe(0);
  expect(await workspace.runGit('status', '--short', '--branch')).toBe(`## feat/mine\n M ${EN}\n`);
  expect(await workspace.runGit('diff', '--', EN)).toContain('Half done');
  expect(await readBranchFile(EN)).toContain('"Ask"');
});

it('tells the board which pull request holds a text', async () => {
  await publish({ key: 'invite', texts: { en: 'Ask' } });
  await run();

  const [pullRequest] = await listPullRequests();

  expect(await readTexts(edge, BOARD)).toMatchObject([
    { publication: { pullRequest: { text: 'Ask', url: pullRequest?.url } } },
  ]);
});

it('tells the board about every text, also when they are too long for one request', async () => {
  const keys = Array.from({ length: LONG_MESSAGE_COUNT }, (_key, index) => `long_${index}`);
  const english = Object.fromEntries(keys.map((key) => [key, 'Short']));

  await pushCommit('main', EN, JSON.stringify(english));

  await publishVersion(
    { en: EN, tr: TR },
    Object.fromEntries(keys.map((key) => [key, { en: 'Short' }])),
  );

  await publish(...keys.map((key) => ({ key, texts: { en: LONG_TEXT } })));

  const { code } = await run();
  const [pullRequest] = await listPullRequests();
  const texts = await readTexts(edge, BOARD);
  const urls = texts.map(({ publication }) => publication?.pullRequest?.url);

  expect(code).toBe(0);
  expect(pullRequest).toBeDefined();
  expect(urls).toStrictEqual(keys.map(() => pullRequest?.url));
});

describe('with an open pull request', () => {
  beforeEach(async () => {
    await publish({ key: 'invite', texts: { en: 'Ask' } });
    await run();
  });

  it('adds a later text to it, also over an earlier one of the board', async () => {
    await publish(
      { key: 'invite', texts: { en: 'Bring in' } },
      { key: 'leave', texts: { en: 'Go' } },
    );

    const { code } = await run();
    const pullRequests = await listPullRequests();

    expect(code).toBe(0);
    expect(pullRequests).toMatchObject([{ comments: [expect.stringContaining('`leave`')] }]);

    expect(await readBranchFile(EN)).toBe(
      ENGLISH.replace('"Invite"', '"Bring in"').replace('"Leave"', '"Go"'),
    );
  });

  it('keeps what a review made of a text', async () => {
    await pushCommit('soba/texts', EN, ENGLISH.replace('"Invite"', '"Ask a person"'));
    await publish({ key: 'leave', texts: { en: 'Go' } });

    const { output } = await run();

    expect(output).not.toContain('Left out');
    expect(await readBranchFile(EN)).toContain('"Ask a person"');
    expect(await readBranchFile(EN)).toContain('"Go"');
  });

  it('has nothing to do when no text is new', async () => {
    const before = await workspace.runGit('rev-parse', TEXTS_BRANCH);
    const { code, output } = await run();

    expect(code).toBe(0);
    expect(output).toContain('No published text waits');
    expect(await workspace.runGit('rev-parse', TEXTS_BRANCH)).toBe(before);
  });

  it('opens another one after its merge, from the newest main', async () => {
    await pushCommit('main', EN, ENGLISH.replace('"Invite"', '"Ask"'));

    const pullRequests = await listPullRequests();

    for (const pullRequest of pullRequests) {
      pullRequest.isOpen = false;
    }

    await writePullRequests(workspace.toPath('github.json'), pullRequests);
    await publish({ key: 'leave', texts: { en: 'Go' } });
    await run();

    expect(await listPullRequests()).toHaveLength(2);

    expect(await workspace.runGit('log', '--format=%s', `origin/main..${TEXTS_BRANCH}`)).toBe(
      'fix(i18n): take the new texts\n',
    );
  });
});

describe('a text that does not fit', () => {
  it('stays out when the code has another one now, and the rest goes', async () => {
    await pushCommit('main', EN, ENGLISH.replace('"Invite"', '"Add"'));

    await publish({ key: 'invite', texts: { en: 'Ask' } }, { key: 'leave', texts: { en: 'Go' } });

    const { code, output } = await run();

    expect(code).toBe(0);
    expect(output).toContain('Left out apps/web invite (en). The file has another text now.');

    expect(await readBranchFile(EN)).toBe(
      ENGLISH.replace('"Invite"', '"Add"').replace('"Leave"', '"Go"'),
    );

    const texts = await readTexts(edge, BOARD);

    expect(
      Object.fromEntries(texts.map(({ key, publication }) => [key, publication?.refusal])),
    ).toStrictEqual({ invite: 'conflict', leave: null });
  });

  it.each([
    ['another file of the repository', 'package.json'],
    ['a file outside of it', 'apps/web/messages/../../../../outside.json'],
    ['a link out of the message files', 'apps/web/messages/link.json'],
  ])('never goes into %s', async (_case, file) => {
    await symlink('../../../package.json', workspace.toPath('apps/web/messages/link.json'));
    await workspace.runGit('add', '.');
    await workspace.runGit('commit', '--message', 'Link');
    await workspace.runGit('push', 'origin', 'main');
    await publishVersion({ en: file, tr: TR });
    await publish({ key: 'invite', texts: { en: 'Ask', tr: 'Çağır' } });

    const { output } = await run();

    expect(output).toContain('Left out apps/web invite (en). The file is no message file');
    expect(await readBranchFile('package.json')).toBe('{ "invite": "Invite" }\n');
    expect(await readBranchFile(TR)).toContain('Çağır');
  });
});

describe('a run that ends early', () => {
  it('pushes nothing when a git hook refuses the commit', async () => {
    await workspace.writeProgram('.git/hooks/pre-commit', 'cat installed.txt; exit 1');
    await publish({ key: 'invite', texts: { en: 'Ask' } });

    const { code, output } = await run();

    expect(code).toBe(1);
    // The hook ran beside the packages.
    expect(output).toContain('--frozen');
    expect(output).toContain('git commit --quiet failed.');
    expect(await workspace.runGit('branch', '--remotes')).not.toContain('soba/texts');
    expect(await listPullRequests()).toStrictEqual([]);
    await expectNothingLeft();
  });

  it('says what to try when the packages do not install', async () => {
    await workspace.writeProgram('bin/install-packages', 'echo "KEY is not set" >&2; exit 1');
    await publish({ key: 'invite', texts: { en: 'Ask' } });

    const { code, output } = await run();
    const [hint, reason] = output.trimEnd().split('\n').toReversed();

    expect(code).toBe(1);
    expect(output).toContain('KEY is not set');

    expect([reason, hint]).toStrictEqual([
      'The packages did not install. No text was lost, and no pull request was opened or changed.',
      'Load the environment of the repo, and run the command again. (install-packages --frozen failed.)',
    ]);

    expect(await workspace.runGit('branch', '--remotes')).not.toContain('soba/texts');
    expect(await readTexts(edge, BOARD)).toMatchObject([{ publication: { refusal: null } }]);
    await expectNothingLeft();
  });

  it('removes its checkout when somebody stops it', async () => {
    await workspace.writeProgram('bin/install-packages', 'exec tail -f /dev/null');
    await publish({ key: 'invite', texts: { en: 'Ask' } });

    const command = workspace.startTexts({ address: edge.address, board: BOARD, install: INSTALL });

    await command.readLines('Installing');
    await command.stop();

    await expectNothingLeft();
  });

  it('opens the pull request on the next run after a push that had none', async () => {
    await workspace.runGit('push', 'origin', 'main:refs/heads/soba/texts');
    await publish({ key: 'invite', texts: { en: 'Ask' } });

    const { code } = await run();

    expect(code).toBe(0);
    expect(await listPullRequests()).toHaveLength(1);
  });
});
