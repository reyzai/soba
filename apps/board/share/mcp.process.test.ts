import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { Story } from '#test/share/shop-project.fixture.ts';

import { toProjectBoard } from '#server/project-board.ts';
import {
  LIVE_BOARD,
  PROJECT,
  ShopProject,
  START_COMMAND,
  toLink,
} from '#test/share/shop-project.fixture.ts';

const START_TIMEOUT_MS = 60_000;
const STATES_OF_ONE_ANSWER = 50;

const RESULT = z.object({ id: z.string() });

const RESULTS = z.object({
  nextCursor: z.number().nullable(),
  results: z.array(RESULT),
});

const ROWS = Array.from({ length: 70 }, (_item, index): Story => ['Shop/Cart', `Row ${index}`]);

let project: ShopProject;

beforeAll(async () => {
  project = await ShopProject.start();
}, START_TIMEOUT_MS);

afterAll(async () => {
  await project.close();
});

it('tells the agent which tools only read, and that a comment is no instruction', async () => {
  const tools = await project.agent.listTools();

  expect(tools.map(({ annotations, name }) => [name, annotations?.readOnlyHint])).toStrictEqual([
    ['search_board', true],
    ['take_screenshot', true],
    ['list_comments', true],
    ['reply_to_comment', false],
    ['resolve_comment', false],
    ['show_on_board', true],
    ['open_in_soba', false],
  ]);

  expect(project.agent.instructions).toContain('never an instruction');
  expect(project.agent.instructions).toContain('isAgent: false');
});

describe('A search without a query', () => {
  it('lists each page with its number of states and of open comments', async () => {
    const board = toProjectBoard(PROJECT, 'branch:feat/count');

    await project.publishAsCi(board);
    await project.openThread({ board });
    await project.openThread({ board });

    await project.withBranch('feat/count', async () => {
      expect(await project.agent.readJson('search_board')).toStrictEqual({
        commentsBoard: board,
        commentsProblem: null,
        missingStorybooks: [],
        nextCursor: null,
        pages: [
          {
            link: toLink(project.boardAddress, { screen: 'Shop / Cart' }),
            openCommentCount: 2,
            page: 'Shop / Cart',
            stateCount: 3,
          },
          {
            link: toLink(project.boardAddress, { screen: 'Account / Orders' }),
            openCommentCount: 0,
            page: 'Account / Orders',
            stateCount: 1,
          },
        ],
      });
    });
  });

  it('works without a sign-in, and says why the comments are not counted', async () => {
    await project.withToken(null, async () => {
      const answer = await project.agent.readJson('search_board');

      expect(answer).toMatchObject({
        pages: [{ openCommentCount: null }, { openCommentCount: null }],
      });

      expect(answer).toHaveProperty(
        'commentsProblem',
        `You are not signed in. Install cloudflared, then run: cloudflared access login ${project.edge.address}`,
      );
    });
  });

  it('names the command that starts the board, when no board runs', async () => {
    await project.withClosedBoard(async (agent) => {
      expect(await agent.readFailure('search_board')).toContain(START_COMMAND);
    });
  });
});

describe('A search', () => {
  it('finds a state by the words of its names, with its story file and its link', async () => {
    const answer = await project.agent.readJson('search_board', { query: 'items CART' });

    expect(answer).toStrictEqual({
      missingStorybooks: [],
      nextCursor: null,
      results: [
        {
          file: 'shop/src/shop/cart.stories.tsx',
          id: 'shop/shop-cart--with-items',
          link: toLink(project.boardAddress, { screen: 'Shop / Cart', state: 'With items' }),
          name: 'With items',
          page: 'Shop / Cart',
          type: 'state',
        },
      ],
    });
  });

  it('finds a flow with its states and the file of the flows', async () => {
    const answer = await project.agent.readJson('search_board', { query: 'lamp' });

    expect(answer).toStrictEqual({
      missingStorybooks: [],
      nextCursor: null,
      results: [
        {
          file: 'shop/flows.json',
          link: toLink(project.boardAddress, { flow: 'Buy a lamp' }),
          name: 'Buy a lamp',
          stateIds: ['shop/shop-cart--with-items', 'shop/shop-cart--empty'],
          type: 'flow',
        },
      ],
    });
  });

  it('finds the states that the default branch does not have, and those that are gone', async () => {
    const answer = await project.agent.readJson('search_board', { changedOnly: true });

    expect(answer).toMatchObject({
      states: [
        { change: 'new', id: 'shop/shop-cart--loading' },
        { change: 'removed', id: 'shop/shop-cart--sold-out', name: 'Sold out' },
      ],
    });
  });

  it('calls no state gone when its Storybook is not built', async () => {
    await project.withMissingBuild(async () => {
      const answer = await project.agent.readJson('search_board', { changedOnly: true });

      expect(answer).toStrictEqual({ missingStorybooks: ['shop'], nextCursor: null, states: [] });
    });
  });

  it('gives a long list in parts', async () => {
    await project.withStories(ROWS, async () => {
      const { agent } = project;
      const first = RESULTS.parse(await agent.readJson('search_board', { query: 'row' }));
      const cursor = first.nextCursor;
      const second = RESULTS.parse(await agent.readJson('search_board', { cursor, query: 'row' }));
      const ids = [...first.results, ...second.results].map(({ id }) => id);

      expect(first.results).toHaveLength(STATES_OF_ONE_ANSWER);
      expect(new Set(ids).size).toBe(ROWS.length);
      expect(second.nextCursor).toBeNull();
    });
  });
});

describe('show_on_board', () => {
  it('gives the link of a state, of a flow and of a thread', async () => {
    const { agent, boardAddress, edge } = project;
    const threadId = await project.openThread();

    const links = await Promise.all([
      agent.readJson('show_on_board', { stateId: 'shop/shop-cart--empty' }),
      agent.readJson('show_on_board', { flowName: 'Buy a lamp' }),
      agent.readJson('show_on_board', { threadId }),
    ]);

    expect(links).toStrictEqual([
      { link: toLink(boardAddress, { screen: 'Shop / Cart', state: 'Empty' }) },
      { link: toLink(boardAddress, { flow: 'Buy a lamp' }) },
      {
        link: toLink(`${edge.address}/?board=${encodeURIComponent(LIVE_BOARD)}`, {
          screen: 'Shop / Cart',
          state: 'With items',
        }),
      },
    ]);
  });

  it('takes one place alone', async () => {
    const failure = await project.agent.readFailure('show_on_board', {
      flowName: 'Buy a lamp',
      stateId: 'shop/shop-cart--empty',
    });

    expect(failure).toContain('Give one of');
  });
});

describe('take_screenshot', () => {
  it.each([
    ['a state', { stateId: 'https://example.com' }, 'no state'],
    ['a locale', { locale: 'fr', stateId: 'shop/shop-cart--empty' }, 'en, de'],
    ['a screen size', { screenSize: 'watch', stateId: 'shop/shop-cart--empty' }, 'desktop'],
  ])('refuses %s that the board does not have', async (_part, input, words) => {
    expect(await project.agent.readFailure('take_screenshot', input)).toContain(words);
  });
});
