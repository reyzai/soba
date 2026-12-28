import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { toProjectBoard } from '#server/project-board.ts';
import { PERSON_ID } from '#test/share/access-edge.fixture.ts';
import { deleteLocalThreads, openLocalThread } from '#test/share/local-thread.fixture.ts';
import {
  CART_PLACE,
  LIVE_BOARD,
  PROJECT,
  ShopProject,
  START_COMMAND,
  toLink,
} from '#test/share/shop-project.fixture.ts';

const START_TIMEOUT_MS = 60_000;
const LONGEST_ANSWER = 25_000;
const THREADS_OF_ONE_ANSWER = 20;
const LONGEST_TEXT = 4000;
const LONG_TEXT = 'a'.repeat(LONGEST_TEXT);

const THREAD = z.looseObject({ id: z.number() });

const THREAD_PART = z.object({
  board: z.string(),
  nextCursor: z.number().nullable(),
  threads: z.array(THREAD),
});

const COMMENTS = z.array(z.object({ text: z.string() }));
const LONG_THREAD = z.object({ comments: COMMENTS, omittedCommentCount: z.number() });

type ThreadPart = z.infer<typeof THREAD_PART>;

let project: ShopProject;

async function listComments(
  input: Readonly<Record<string, number | string>> = {},
): Promise<ThreadPart> {
  return THREAD_PART.parse(await project.agent.readJson('list_comments', input));
}

async function readIds(board: string, cursor = 0): Promise<readonly number[]> {
  const { nextCursor, threads } = await listComments({ board, cursor });
  const ids = threads.map(({ id }) => id);

  return nextCursor === null ? ids : [...ids, ...(await readIds(board, nextCursor))];
}

// Opens one with the same ID on this computer and on the board of the git branch.
async function openThreadOnBothBoards(branch: string): Promise<number> {
  const board = toProjectBoard(PROJECT, `branch:${branch}`);

  await project.publishAsCi(board);

  const threadId = await openLocalThread(project.boardAddress, { text: 'Too high' });

  await Promise.all(Array.from({ length: threadId }, async () => project.openThread({ board })));

  return threadId;
}

beforeAll(async () => {
  project = await ShopProject.start();
}, START_TIMEOUT_MS);

afterAll(async () => {
  await project.close();
});

describe('A list of comments', () => {
  it('tells the state, the view, and who wrote each comment', async () => {
    const threadId = await project.openThread({
      text: 'Make it red',
      token: project.edge.teammateToken,
    });

    const { board, threads } = await listComments({ threadId });

    expect(board).toBe(LIVE_BOARD);

    expect(threads).toMatchObject([
      {
        comments: [{ author: 'bob', isAgent: false, isYou: false, text: 'Make it red' }],
        element: '#pay',
        id: threadId,
        link: toLink(`${project.edge.address}/?board=${encodeURIComponent(LIVE_BOARD)}`, {
          screen: 'Shop / Cart',
          state: 'With items',
        }),
        page: 'Shop / Cart',
        state: 'With items',
        stateId: 'shop/shop-cart--with-items',
        status: 'open',
        view: CART_PLACE.view,
      },
    ]);
  });

  it('marks the comments of the person that the agent works for', async () => {
    const { threads } = await listComments({ threadId: await project.openThread() });

    expect(threads).toMatchObject([{ comments: [{ isAgent: false, isYou: true }] }]);
  });

  it('can hold the threads of one state alone', async () => {
    const id = await project.openThread({
      place: { screen: 'Account / Orders', state: 'No orders' },
    });

    // Another state of the same page.
    await project.openThread({ place: { screen: 'Account / Orders', state: 'Late orders' } });

    const { threads } = await listComments({ stateId: 'shop/account-orders--no-orders' });

    expect(threads.map((thread) => thread.id)).toStrictEqual([id]);
  });

  it('has at most 20 threads', async () => {
    const board = toProjectBoard(PROJECT, 'branch:many-threads');

    await project.publishAsCi(board);

    const ids = await Promise.all(
      Array.from({ length: 25 }, async () => project.openThread({ board })),
    );

    const { threads } = await listComments({ board });

    expect(threads).toHaveLength(THREADS_OF_ONE_ANSWER);
    expect(new Set(await readIds(board))).toStrictEqual(new Set(ids));
  });

  it('comes in parts of less than 25,000 characters', async () => {
    const board = toProjectBoard(PROJECT, 'branch:long-texts');

    await project.publishAsCi(board);

    const ids = await Promise.all(
      Array.from({ length: 10 }, async () => project.openThread({ board, text: LONG_TEXT })),
    );

    const text = JSON.stringify(await project.agent.readJson('list_comments', { board }));

    expect(text.length).toBeLessThan(LONGEST_ANSWER);
    expect(new Set(await readIds(board))).toStrictEqual(new Set(ids));
  });

  it('comes from the board of the default branch, when the git branch has none', async () => {
    await project.withBranch('feat/alone', async () => {
      expect(await listComments()).toMatchObject({ board: toProjectBoard(PROJECT, 'branch:main') });
    });
  });

  it('comes from the board of the default branch, when a commit is checked out', async () => {
    await project.withDetachedHead(async () => {
      expect(await listComments()).toMatchObject({ board: toProjectBoard(PROJECT, 'branch:main') });
    });
  });

  it('has the names of the state without its ID, when no board runs on this computer', async () => {
    const threadId = await project.openThread();

    await project.withClosedBoard(async (agent) => {
      expect(await agent.readJson('list_comments', { threadId })).toMatchObject({
        threads: [{ page: 'Shop / Cart', state: 'With items', stateId: null }],
      });
    });
  });
});

it('says whom a comment mentions', async () => {
  await project.visitBoard(LIVE_BOARD);

  const threadId = await project.openThread({
    mentions: [
      { id: PERSON_ID, kind: 'person', name: 'alice', start: 0 },
      { kind: 'agent', name: 'Codex', start: 11 },
    ],
    text: '@alice and @Codex',
    token: project.edge.teammateToken,
  });

  const { threads } = await listComments({ threadId });

  expect(threads).toMatchObject([
    {
      comments: [
        {
          agentName: null,
          mentions: [
            { isYou: true, kind: 'person', name: 'alice' },
            { isYou: false, kind: 'agent', name: 'Codex' },
          ],
        },
      ],
    },
  ]);
});

describe('A thread that is too long for one answer', () => {
  it('keeps its first comment and its newest ones, and says how many are left out', async () => {
    const threadId = await project.openThread({ text: 'The first one' });
    const replies = Array.from({ length: 8 }, () => LONG_TEXT);

    await Promise.all(
      replies.map(async (text) =>
        project.agent.readJson('reply_to_comment', { board: LIVE_BOARD, text, threadId }),
      ),
    );

    const answer = await listComments({ threadId });
    const { comments, omittedCommentCount } = LONG_THREAD.parse(answer.threads[0]);

    expect(JSON.stringify(answer).length).toBeLessThan(LONGEST_ANSWER);
    expect(comments[0]).toStrictEqual({ text: 'The first one' });
    expect(omittedCommentCount).toBeGreaterThan(0);
    expect(comments.length + omittedCommentCount).toBe(replies.length + 1);
  });
});

describe('An answer of the agent', () => {
  it('stands on the board with the mark of an agent', async () => {
    const threadId = await project.openThread();
    const input = { board: LIVE_BOARD, text: 'Moved it up.', threadId };
    const reply = await project.agent.readJson('reply_to_comment', input);
    const { threads } = await listComments({ threadId });

    expect(reply).toMatchObject({
      comment: { isAgent: true, isYou: true, text: 'Moved it up.' },
      link: threads[0]?.['link'],
    });

    expect(threads).toMatchObject([{ comments: [{ isAgent: false }, { text: 'Moved it up.' }] }]);
  });

  it('has at most 4,000 characters', async () => {
    const threadId = await project.openThread();
    const text = `${LONG_TEXT}!`;

    expect(
      await project.agent.readFailure('reply_to_comment', { board: LIVE_BOARD, text, threadId }),
    ).toContain('4000');

    const { threads } = await listComments({ threadId });

    expect(threads).toMatchObject([{ comments: [{ text: 'Too low' }] }]);
  });

  it('can resolve the thread, which then leaves the open ones', async () => {
    const board = toProjectBoard(PROJECT, 'branch:resolve');

    await project.publishAsCi(board);

    const threadId = await project.openThread({ board });
    const answer = await project.agent.readJson('resolve_comment', { board, threadId });

    expect(answer).toStrictEqual({ board, status: 'resolved', threadId });
    expect(await listComments({ board })).toMatchObject({ threads: [] });

    expect(await listComments({ board, status: 'resolved' })).toMatchObject({
      threads: [{ id: threadId }],
    });
  });
});

describe('A project with a server and with comments on this computer', () => {
  it('gives the comments of this computer, and names the way to those of the team', async () => {
    const teamId = await project.openThread({ text: 'From the team' });
    const localId = await openLocalThread(project.boardAddress, { text: 'From this computer' });
    const local = await project.agent.readJson('list_comments');
    const team = await project.agent.readJson('list_comments', { board: 'team', threadId: teamId });

    expect(local).toMatchObject({
      board: 'this-mac',
      threads: [{ comments: [{ text: 'From this computer' }], id: localId }],
    });

    expect(team).toMatchObject({
      board: LIVE_BOARD,
      threads: [{ comments: [{ text: 'From the team' }] }],
    });

    // One line says how to get the other comments.
    expect(local).toHaveProperty('otherBoard', expect.stringContaining('"team"'));
    expect(team).toHaveProperty('otherBoard', expect.stringContaining('"this-mac"'));

    await deleteLocalThreads(project.boardAddress);

    expect(await listComments()).toMatchObject({ board: LIVE_BOARD });
  });

  it('gives the comments of the team, when each one of this computer is resolved', async () => {
    const threadId = await openLocalThread(project.boardAddress, { text: 'Too high' });

    await project.agent.readJson('resolve_comment', { board: 'this-mac', threadId });

    expect(await listComments()).toMatchObject({ board: LIVE_BOARD });

    await deleteLocalThreads(project.boardAddress);
  });
});

// An agent with an older skill names none.
describe('A thread without the name of its board', () => {
  it('is the one of this computer, when the team has none with its ID', async () => {
    await project.withBranch('feat/local-thread', async () => {
      const threadId = await openLocalThread(project.boardAddress, { text: 'Too high' });
      const { agent } = project;

      expect(
        await agent.readJson('reply_to_comment', { text: 'Moved it down.', threadId }),
      ).toMatchObject({ board: 'this-mac', comment: { text: 'Moved it down.' } });

      expect(await agent.readJson('resolve_comment', { threadId })).toStrictEqual({
        board: 'this-mac',
        status: 'resolved',
        threadId,
      });

      // The agent can still look at the thread that it resolved.
      expect(await listComments({ threadId })).toMatchObject({ board: 'this-mac' });
    });

    await deleteLocalThreads(project.boardAddress);
  });

  it('is the one of the team, when this computer has none with its ID', async () => {
    const threadId = await project.openThread();

    expect(
      await project.agent.readJson('reply_to_comment', { text: 'Moved it up.', threadId }),
    ).toMatchObject({ board: LIVE_BOARD });

    expect(await project.agent.readJson('resolve_comment', { threadId })).toMatchObject({
      board: LIVE_BOARD,
    });
  });

  it('gets no answer, when both boards have one with its ID', async () => {
    const threadId = await openThreadOnBothBoards('feat/both');

    await project.withBranch('feat/both', async () => {
      const failure = await project.agent.readFailure('reply_to_comment', {
        text: 'Done.',
        threadId,
      });

      expect(failure).toContain('"this-mac"');
      expect(failure).toContain('"team"');

      expect(await project.agent.readFailure('resolve_comment', { threadId })).toBe(failure);
    });

    expect(await listComments({ board: 'this-mac', threadId })).toMatchObject({
      threads: [{ comments: [{ text: 'Too high' }], status: 'open' }],
    });

    await deleteLocalThreads(project.boardAddress);
  });

  it('gets no answer, when nobody can ask the team', async () => {
    const threadId = await openLocalThread(project.boardAddress, { text: 'Too high' });

    await project.withToken(null, async () => {
      expect(await project.agent.readFailure('resolve_comment', { threadId })).toContain(
        '"this-mac"',
      );
    });

    await deleteLocalThreads(project.boardAddress);
  });
});

describe('A thread without the name of its board, when no board runs on this computer', () => {
  it('gets no answer, when both boards have one with its ID', async () => {
    const board = toProjectBoard(PROJECT, 'branch:feat/closed');
    const threadId = await openThreadOnBothBoards('feat/closed');

    await project.withBranch('feat/closed', async () => {
      await project.withClosedBoard(async (agent) => {
        const input = { text: 'Done.', threadId };

        expect(await agent.readFailure('reply_to_comment', input)).toContain('"this-mac"');
        expect(await agent.readFailure('resolve_comment', { threadId })).toContain('"this-mac"');
      });
    });

    // Nobody on the team saw an answer.
    expect(await listComments({ board, threadId })).toMatchObject({
      threads: [{ comments: [{ text: 'Too low' }], status: 'open' }],
    });

    await deleteLocalThreads(project.boardAddress);
  });

  it('waits for the board of this computer, when only that one has it', async () => {
    const threadId = await openLocalThread(project.boardAddress, { text: 'Too high' });

    await project.withBranch('feat/alone', async () => {
      await project.withClosedBoard(async (agent) => {
        expect(await agent.readFailure('resolve_comment', { threadId })).toContain(START_COMMAND);
      });
    });

    await deleteLocalThreads(project.boardAddress);
  });

  it('is the one of the team, on a computer where nobody started a board', async () => {
    const threadId = await project.openThread();

    await project.withUnusedComputer(async (agent) => {
      expect(
        await agent.readJson('reply_to_comment', { text: 'Moved it up.', threadId }),
      ).toMatchObject({ board: LIVE_BOARD });

      expect(await agent.readJson('resolve_comment', { threadId })).toMatchObject({
        board: LIVE_BOARD,
      });
    });
  });
});

describe('The token of the person', () => {
  it('is never in a failure, also when the server refuses it', async () => {
    const { agent, edge } = project;

    await project.withToken(edge.teammateToken, async () => {
      const failure = await agent.readFailure('list_comments');

      expect(failure).toContain(`cloudflared access login ${edge.address}`);
      expect(failure).not.toContain(edge.teammateToken);
    });
  });
});
