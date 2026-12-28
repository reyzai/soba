import { afterAll, beforeAll, expect, it } from 'vitest';

import { Agent } from '#test/share/agent.fixture.ts';
import { openLocalThread } from '#test/share/local-thread.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';
import { START_COMMAND, toLink, writeIndex } from '#test/share/shop-project.fixture.ts';

const START_TIMEOUT_MS = 60_000;

const CART = { screen: 'Shop / Cart', state: 'Empty' };

// No program listens here.
const CLOSED_PORT = 1;

let agent: Agent;
let boardAddress: string;
let workspace: Workspace;

// A project that has no server.
beforeAll(async () => {
  workspace = await Workspace.create('feat/cart');

  await workspace.writeFiles({
    'soba.config.json': JSON.stringify({
      commands: { start: START_COMMAND },
      storybooks: [{ app: 'shop', prefix: 'shop' }],
    }),
  });

  await workspace.build('shop/storybook-static', {
    'index.json': writeIndex([['Shop/Cart', 'Empty']]),
  });

  const port = await workspace.startDevServer();

  boardAddress = `http://localhost:${port}/`;
  agent = await Agent.start(workspace, port);
}, START_TIMEOUT_MS);

afterAll(async () => {
  await agent.stop();
  await workspace.remove();
});

it('lets an agent read a comment of its person, answer it and resolve it', async () => {
  const threadId = await openLocalThread(boardAddress, { place: CART, text: 'Too low' });
  const link = toLink(boardAddress, CART);

  expect(await agent.readJson('list_comments')).toMatchObject({
    board: 'this-mac',
    otherBoard: null,
    threads: [
      {
        comments: [{ isAgent: false, isYou: true, text: 'Too low' }],
        id: threadId,
        link,
        stateId: 'shop/shop-cart--empty',
      },
    ],
  });

  const thread = { board: 'this-mac', threadId };

  expect(await agent.readJson('search_board')).toMatchObject({
    commentsBoard: 'this-mac',
    pages: [{ openCommentCount: 1 }],
  });

  expect(await agent.readJson('show_on_board', thread)).toStrictEqual({ link });

  expect(
    await agent.readJson('reply_to_comment', { ...thread, text: 'Moved it up.' }),
  ).toMatchObject({ board: 'this-mac', comment: { isAgent: true, isYou: true }, link });

  expect(await agent.readJson('resolve_comment', thread)).toStrictEqual({
    ...thread,
    status: 'resolved',
  });

  expect(await agent.readJson('list_comments')).toMatchObject({ threads: [] });
});

it('tells the agent how to start the board that has the comments', async () => {
  const other = await Agent.start(workspace, CLOSED_PORT);

  expect(await other.readFailure('list_comments')).toContain(START_COMMAND);

  await other.stop();
});
