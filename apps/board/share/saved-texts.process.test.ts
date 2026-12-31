import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TextEdit } from '#server/text-edit.ts';

import { toLiveBoard } from '#server/live-board.ts';
import { PERSON_ID } from '#test/share/access-edge.fixture.ts';
import { dropText, readTexts, saveText } from '#test/share/board-page.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const EN = 'apps/web/messages/en.json';

// The file of a person has a layout of its own, and the command keeps it.
const ENGLISH = '{ "invite":   "Invite",\n  "leave": "Leave" }\n';

const READ_CATALOGS = import.meta.resolve('../../../packages/bridge/src/read-catalogs.ts');

// What the build of a Storybook does with the message files of its app.
const READ_MESSAGES = `
import { readCatalogs } from '${READ_CATALOGS}';

const files = { en: 'messages/en.json' };

process.stdout.write(JSON.stringify(await readCatalogs([{ files, name: 'apps/web' }], '.')));
`;

const { close, edge } = await startServerStack();

let branch = '';
let workspace: Workspace;

// Each test has a branch of its own, so its board has no text of another one.
function toBoard(): string {
  return toLiveBoard(PERSON_ID, branch);
}

async function readMessages(): Promise<string> {
  return readFile(workspace.toPath(EN), 'utf-8');
}

// A teammate saves a text on the board of the person.
async function save(key: string, text: string): Promise<void> {
  await saveText(edge, toBoard(), { key, texts: { en: text }, token: edge.teammateToken });
}

async function waitForTexts(expected: readonly Partial<TextEdit>[]): Promise<void> {
  await vi.waitFor(
    async () => {
      expect(await readTexts(edge, toBoard())).toMatchObject(expected);
    },
    { timeout: 10_000 },
  );
}

afterAll(close);

beforeEach(async (context) => {
  branch = context.task.id;
  workspace = await Workspace.create(branch);

  await workspace.signIn(edge.address, edge.personToken);
  await workspace.addApp('web', 'web, first');
  await workspace.writeFiles({ [EN]: ENGLISH, 'apps/web/read-messages.ts': READ_MESSAGES });
});

afterEach(async () => {
  edge.isWorkerOlder = false;
  await workspace.remove();
});

describe('a saved text of the shared board', () => {
  it('goes into the message file with the name of its author, and into the next version', async () => {
    const command = await workspace.startSharingMessages(edge.address);

    await command.readLines('Published');
    await save('invite', 'Ask "a" person');

    expect(await command.readLines('New text')).toContain(
      `New text of bob in ${EN}, invite: Ask "a" person`,
    );

    await command.readLines('Published');

    expect(await readMessages()).toBe(ENGLISH.replace('"Invite"', String.raw`"Ask \"a\" person"`));

    await waitForTexts([]);

    expect(await workspace.runGit('log', '--oneline')).toBe('');
  });

  it('waits until the person shares again', async () => {
    const first = await workspace.startSharingMessages(edge.address);

    await first.readLines('Published');
    await first.stop();
    await save('invite', 'Ask');

    expect(await readMessages()).toBe(ENGLISH);

    const second = await workspace.startSharingMessages(edge.address);

    await second.readLines('New text');

    expect(await readMessages()).toBe(ENGLISH.replace('Invite', 'Ask'));
  });

  it('comes again after a lost connection', async () => {
    const command = await workspace.startSharingMessages(edge.address);

    await command.readLines('Published');
    await save('invite', 'Ask');
    await command.readLines('New text');
    edge.closeSockets();
    await save('leave', 'Go');

    expect(await command.readLines('New text')).toContain('leave: Go');
  });

  it('changes in the file with its author, and goes out of it when somebody drops it', async () => {
    const command = await workspace.startSharingMessages(edge.address);

    await command.readLines('Published');
    // The build that runs after the first text ends only later, so no version has a text of this test.
    await workspace.savePage('web', 'slow');
    await save('invite', 'Ask');
    await command.readLines('invite: Ask');
    await save('invite', 'Bring in');
    await command.readLines('invite: Bring in');

    expect(await readMessages()).toBe(ENGLISH.replace('Invite', 'Bring in'));

    await waitForTexts([{ codeText: 'Bring in' }]);

    const [edit] = await readTexts(edge, toBoard());

    await dropText(edge, toBoard(), edit?.id ?? 0);
    await command.readLines('invite: Invite');
    await waitForTexts([]);

    expect(await readMessages()).toBe(ENGLISH);
  });
});

describe('the command leaves the files alone', () => {
  it('when the file has another text, and tells it on both sides', async () => {
    const command = await workspace.startSharingMessages(edge.address);

    await command.readLines('Published');
    // The build of this change ends only later, so the board still shows the text from before.
    await workspace.savePage('web', 'slow');

    const changed = ENGLISH.replace('Invite', 'Add people');

    await workspace.writeFiles({ [EN]: changed });
    await save('invite', 'Ask');

    expect(await command.readLines('The file has')).toContain('Left out the new text of bob');
    await waitForTexts([{ codeRefusal: 'conflict' }]);

    expect(await readMessages()).toBe(changed);
  });

  it('when the file got another text before the person shared again', async () => {
    const first = await workspace.startSharingMessages(edge.address);

    await first.readLines('Published');
    await first.stop();
    await save('invite', 'Ask');

    const changed = ENGLISH.replace('Invite', 'Add people');

    await workspace.writeFiles({ [EN]: changed });

    const second = await workspace.startSharingMessages(edge.address);

    expect(await second.readLines('The file has')).toContain('Left out the new text of bob');
    await waitForTexts([{ conflict: { text: 'Add people' } }]);

    expect(await readMessages()).toBe(changed);

    // The person reads each one once.
    await workspace.savePage('web', 'web, second');
    await second.readLines('Published');
    await save('leave', 'Go');

    expect(await second.readLines('leave: Go')).not.toContain('Left out');
  });

  it('when the text brings markup, or no Storybook of this computer has the message', async () => {
    const secret = 'apps/web/messages/settings.json';

    await workspace.writeFiles({ [secret]: '{ "run": "build" }' });

    const command = await workspace.startSharingMessages(edge.address);

    await command.readLines('Published');
    await save('invite', '<img src="x" onerror="run()">');

    expect(await command.readLines('markup')).toContain('Left out');

    // Another program of the person publishes a message that the build of the command does not have. Git ignores its
    // folder, because the command would publish again after a change.
    const text = { form: null, path: ['run'], placeholders: [], text: 'build' };
    const messages = { run: { places: 1, texts: { en: [text] } } };
    const catalogs = { 'apps/web': { files: { en: secret }, messages, reserved: [] } };

    await workspace.build('reports/forged', { 'texts.json': JSON.stringify(catalogs) });
    await workspace.run(['--server', edge.address, 'web=./reports/forged']);
    await save('run', 'remove');

    expect(await command.readLines('no message file')).toContain('remove');
    expect(await readFile(workspace.toPath(secret), 'utf-8')).toBe('{ "run": "build" }');
    expect(await readMessages()).toBe(ENGLISH);
  });

  it('for a text of the branch from before', async () => {
    const command = await workspace.startSharingMessages(edge.address);

    await command.readLines('Published');
    await workspace.runGit('switch', '--orphan', `${branch}-next`);
    await save('invite', 'Ask');
    branch = `${branch}-next`;
    await workspace.savePage('web', 'web, next');
    await command.readLines('Published');
    await save('leave', 'Go');
    await command.readLines('leave: Go');

    expect(await readMessages()).toBe(ENGLISH.replace('Leave', 'Go'));
  });
});

describe('a message whose variable has markup', () => {
  it('keeps new markup out, and lets new words in', async () => {
    const count = '{n, plural, one {<b>One</b> person} other {# people}}';
    const messages = `{ "members": "${count} here" }`;

    await workspace.writeFiles({ [EN]: messages });

    const command = await workspace.startSharingMessages(edge.address);

    await command.readLines('Published');
    await save('members', `${count} here <img src="x" onerror="run()">`);

    expect(await command.readLines('markup')).toContain('Left out');
    expect(await readMessages()).toBe(messages);

    await save('members', `${count} now`);
    await command.readLines('New text');

    expect(await readMessages()).toBe(messages.replace('here', 'now'));
  });
});

describe('a command that takes no texts', () => {
  it('when the person turned it off', async () => {
    const command = await workspace.startSharingMessages(edge.address, ['--no-texts']);

    await command.readLines('Published');
    await save('invite', 'Ask');
    await workspace.savePage('web', 'web, second');
    await command.readLines('Published');

    expect(await readMessages()).toBe(ENGLISH);
    expect(await readTexts(edge, toBoard())).toMatchObject([{ codeText: null }]);
  });

  it('when the server is from before, and publishes all the same', async () => {
    edge.isWorkerOlder = true;

    const command = await workspace.startSharingMessages(edge.address);
    const output = await command.readLines('wait until');

    expect(output).toContain('Published');
    expect(output).toContain('runs an older Soba, which sends no new texts');

    await workspace.savePage('web', 'web, second');

    expect(await command.readLines('Published')).not.toContain('older');
  });
});
