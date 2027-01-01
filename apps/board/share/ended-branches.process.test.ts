import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { toLiveBoard } from '#server/live-board.ts';
import { PERSON_ID } from '#test/share/access-edge.fixture.ts';
import { startServerStack } from '#test/share/server-stack.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const NEXT = 'feat/next';
const COMMENT = { anchor: null, place: 'web/people', point: { x: 1, y: 1 }, text: 'Too low' };

const { close, edge } = await startServerStack();

let count = 0;
let branch = '';
let workspace: Workspace;

// Publishes the branch that is checked out, and ends the command.
async function publishBranch(): Promise<string> {
  const command = await workspace.startSharing(edge.address, ['web']);
  const output = await command.readLines('Published');

  await command.stop();

  return output;
}

async function sendComment(): Promise<void> {
  const board = encodeURIComponent(toLiveBoard(PERSON_ID, branch));
  const path = `/api/boards/${board}/threads`;
  const response = await edge.sendFromPage(path, { body: COMMENT, method: 'POST' });

  expect(response.ok).toBe(true);
}

// The branch is gone from this clone, as after its merge.
async function dropBranch(): Promise<void> {
  await workspace.runGit('switch', '--create', NEXT);
  await workspace.runGit('branch', '--delete', '--force', branch);
}

afterAll(close);

// Each test has a branch of its own, on one server.
beforeEach(async () => {
  count += 1;
  branch = `feat/menu-${String(count)}`;
  workspace = await Workspace.create(branch);

  await workspace.signIn(edge.address, edge.personToken);
  await workspace.addApp('web', 'web, first');
  await workspace.saveCommit();
});

afterEach(async () => {
  await workspace.remove();
});

describe('the next share', () => {
  it('deletes the board of a branch that is gone', async () => {
    await publishBranch();
    await dropBranch();

    expect(await publishBranch()).toContain(
      `Deleted your board of ${branch}, because the branch is gone.`,
    );

    expect(await edge.listBoards()).not.toContain(toLiveBoard(PERSON_ID, branch));
  });

  it('keeps the board of a branch that is not checked out', async () => {
    await publishBranch();
    await workspace.runGit('switch', '--create', NEXT);

    expect(await publishBranch()).not.toContain('Deleted');
    expect(await edge.listBoards()).toContain(toLiveBoard(PERSON_ID, branch));
  });

  it('keeps the board while a remote has the branch', async () => {
    await workspace.runGit('init', '--bare', '.git/remote.git');
    await workspace.runGit('remote', 'add', 'origin', '.git/remote.git');
    await workspace.runGit('push', 'origin', branch);
    await publishBranch();
    await dropBranch();

    expect(await publishBranch()).not.toContain('Deleted');

    await workspace.runGit('push', 'origin', '--delete', branch);

    expect(await publishBranch()).toContain(`Deleted your board of ${branch}`);
  });

  it('deletes the board of a pushed branch that only this clone still has', async () => {
    await workspace.runGit('init', '--bare', '.git/remote.git');
    await workspace.runGit('remote', 'add', 'origin', '.git/remote.git');
    await workspace.runGit('push', '--set-upstream', 'origin', branch);
    await publishBranch();
    await workspace.runGit('push', 'origin', '--delete', branch);

    // The branch is still checked out.
    expect(await publishBranch()).not.toContain('Deleted');

    await workspace.runGit('switch', '--create', NEXT);

    expect(await publishBranch()).toContain(`Deleted your board of ${branch}`);
  });

  it('keeps the board when a remote gives no answer', async () => {
    await publishBranch();
    await workspace.runGit('remote', 'add', 'origin', '.git/missing.git');
    await dropBranch();

    expect(await publishBranch()).not.toContain('Deleted');
    expect(await edge.listBoards()).toContain(toLiveBoard(PERSON_ID, branch));
  });

  it('keeps an open comment, and says how to delete its board', async () => {
    await publishBranch();
    await sendComment();
    await dropBranch();

    expect(await publishBranch()).toContain(`delete --branch ${branch}`);
    expect(await edge.listBoards()).toContain(toLiveBoard(PERSON_ID, branch));
  });
});

describe('soba delete', () => {
  it('deletes the live board of a branch, also when it has comments and Git has it no more', async () => {
    await publishBranch();
    await sendComment();
    await dropBranch();

    const args = ['--branch', branch, '--server', edge.address];
    const { code, output } = await workspace.runDelete(args);

    expect(output).toContain(`Deleted your board of ${branch}.`);
    expect(code).toBe(0);
    expect(await edge.listBoards()).not.toContain(toLiveBoard(PERSON_ID, branch));
  });

  it('deletes nothing when one of the branches has no board', async () => {
    await publishBranch();

    const args = ['--branch', branch, '--branch', 'feat/typo', '--server', edge.address];
    const { code, output } = await workspace.runDelete(args);

    expect(output).toContain('You have no live board of feat/typo. Nothing is deleted.');
    expect(code).toBe(1);
    expect(await edge.listBoards()).toContain(toLiveBoard(PERSON_ID, branch));
  });
});

it('deletes the board of a branch that is gone when the board of this computer starts', async () => {
  await publishBranch();
  await dropBranch();

  const command = await workspace.startBoard(['web']);

  expect(await command.readLines('Deleted')).toContain(`Deleted your board of ${branch}`);
  expect(await edge.listBoards()).not.toContain(toLiveBoard(PERSON_ID, branch));
});
