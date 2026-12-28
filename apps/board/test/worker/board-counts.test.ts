import type { JWTPayload } from 'jose';

import { runDurableObjectAlarm } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect, it, vi } from 'vitest';
import { z } from 'zod';

import { PUBLISHED_BOARD } from '#server/published-board.ts';

import type { Files } from './upload.ts';

import { ALICE, ALICES_BOARD, CI } from './access-token.ts';
import { openThread } from './thread-request.ts';
import { toBoardPath, uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const MAIN = 'branch:main';

const BOARDS = z.object({ boards: z.array(PUBLISHED_BOARD) });

function toStories(states: readonly string[]): Files {
  const entries = Object.fromEntries(
    states.map((id) => [id, { id, name: id, tags: [], title: 'Members' }]),
  );

  return {
    'storybooks.json': JSON.stringify({ prefixes: ['web'] }),
    'web/index.json': JSON.stringify({ entries }),
  };
}

async function publishStates(
  board: string,
  states: readonly string[],
  claims: JWTPayload = CI,
): Promise<void> {
  await uploadVersion(claims, board, toStories(states));
}

async function findBoard(name: string): Promise<z.infer<typeof PUBLISHED_BOARD> | undefined> {
  const response = await send(ALICE, '/api/boards');

  return BOARDS.parse(await response.json()).boards.find((board) => board.name === name);
}

// The server counts after its answer to the publish.
async function waitForNewStates(board: string, count: number): Promise<void> {
  await vi.waitFor(async () => {
    expect(await findBoard(board)).toMatchObject({ newStateCount: count });
  });
}

it('counts the states of a branch and of a live board that main does not have', async () => {
  await publishStates(MAIN, ['full', 'empty']);
  await publishStates('branch:feat/count', ['full', 'invited', 'expired']);
  await publishStates(ALICES_BOARD, ['full', 'empty'], ALICE);

  await waitForNewStates('branch:feat/count', 2);
  await waitForNewStates(ALICES_BOARD, 0);

  expect(await findBoard(MAIN)).not.toHaveProperty('newStateCount');
});

it('takes the states away that a publish of main brings', async () => {
  const branch = 'branch:feat/merged';

  await publishStates(MAIN, ['full']);
  await publishStates(branch, ['full', 'invited', 'expired']);
  await waitForNewStates(branch, 2);

  const before = await findBoard(branch);

  await publishStates(MAIN, ['full', 'invited']);
  await waitForNewStates(branch, 1);

  const after = await findBoard(branch);

  expect(after?.publishedAt).toBe(before?.publishedAt);

  await publishStates(MAIN, ['full', 'invited', 'expired']);
  await waitForNewStates(branch, 0);
});

it('leaves the boards of another project as they are', async () => {
  const branch = 'branch:feat/first';
  const otherKey = 'new-states/other:branch:feat/first';

  await publishStates(MAIN, ['full']);
  await publishStates(branch, ['full', 'invited']);
  await waitForNewStates(branch, 1);

  await env.STORIES.put(otherKey, JSON.stringify(['web/invited']), {
    customMetadata: { count: '1', version: 'one' },
  });

  await publishStates(MAIN, ['full', 'invited']);
  await waitForNewStates(branch, 0);

  const other = await env.STORIES.head(otherKey);

  expect(other?.customMetadata).toMatchObject({ count: '1' });
});

it('counts nothing for a version without a list of its stories', async () => {
  const branch = 'branch:feat/no-list';

  await publishStates(MAIN, ['full']);
  await publishStates(branch, ['full', 'invited']);
  await waitForNewStates(branch, 1);
  await uploadVersion(CI, branch, { 'web/iframe.html': 'no list' });

  expect(await findBoard(branch)).not.toHaveProperty('newStateCount');
});

it('forgets the count with the board', async () => {
  const branch = 'branch:feat/deleted';

  await publishStates(MAIN, ['full']);
  await publishStates(branch, ['invited']);
  await waitForNewStates(branch, 1);
  await send(CI, toBoardPath(branch), { method: 'DELETE' });

  expect(await env.STORIES.head(`new-states/${branch}`)).toBeNull();
});

it('tells the open comments of a board', async () => {
  const branch = 'branch:feat/comments';

  await openThread(branch);
  await runDurableObjectAlarm(env.BOARDS.getByName(branch));

  expect(await findBoard(branch)).toMatchObject({ openCommentCount: 1 });
});
