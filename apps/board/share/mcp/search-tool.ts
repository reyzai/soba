import type { McpServer } from '@modelcontextprotocol/server';

import { z } from 'zod';

import type { ConfigFile } from '#share/config-file.ts';
import type { Flow } from '#src/flow.ts';

import { listFlowStates } from '#src/flow.ts';
import { toFlowHref, toScreenHref } from '#src/place-href.ts';

import type { LocalState } from './local-board.ts';

import { findThreads } from './find-threads.ts';
import { readThreadPlace } from './listed-thread.ts';
import { LocalBoard } from './local-board.ts';
import { openCommentBoard } from './open-comment-board.ts';
import { readNewerConfig } from './read-newer-config.ts';
import { TeamServer } from './team-server.ts';
import { takeFirstItems, toAnswer } from './tool-answer.ts';
import { CURSOR } from './tool-input.ts';

const MAX_PAGES = 60;
const MAX_STATES = 50;

const SEARCH_INPUT = z.object({
  changedOnly: z
    .boolean()
    .default(false)
    .describe(
      'Gives only the states that the default branch does not have, and those that are gone.',
    ),
  cursor: CURSOR,
  query: z
    .string()
    .optional()
    .describe(
      'Words of the name of a page, a state or a flow. Without it, the answer is each page.',
    ),
});

type SearchInput = z.infer<typeof SEARCH_INPUT>;

interface OpenComments {
  // The board that has them.
  readonly board: string | null;
  // The number of open threads of each page.
  readonly counts: ReadonlyMap<string | undefined, number> | null;
  // Why nobody knows the numbers.
  readonly problem: string | null;
}

interface Page {
  readonly link: string;
  readonly openCommentCount: number | null;
  readonly page: string;
  readonly stateCount: number;
}

interface BoardPart {
  readonly missingStorybooks: readonly string[];
  readonly nextCursor: number | null;
}

interface PagePart extends BoardPart {
  readonly commentsBoard: string | null;
  readonly commentsProblem: string | null;
  readonly pages: readonly Page[];
}

interface FoundFlow {
  // The file with every flow, from the folder of the settings.
  readonly file: string | null;
  readonly link: string;
  readonly name: string;
  readonly stateIds: readonly string[];
  readonly type: 'flow';
}

type FoundState = LocalState & { readonly type: 'state' };

interface ResultPart extends BoardPart {
  readonly results: readonly (FoundFlow | FoundState)[];
}

type StateName = Pick<LocalState, 'id' | 'name' | 'page'>;

type StateChange =
  (LocalState & { readonly change: 'new' }) | (StateName & { readonly change: 'removed' });

interface ChangePart extends BoardPart {
  readonly states: readonly StateChange[];
}

interface StateChanges {
  readonly changes: readonly StateChange[];
  readonly missingStorybooks: readonly string[];
}

interface ListPart<Item> {
  readonly items: readonly Item[];
  readonly nextCursor: number | null;
}

function hasWords(text: string, query = ''): boolean {
  const lowerCased = text.toLowerCase();

  return query
    .toLowerCase()
    .split(/\s+/u)
    .every((word) => lowerCased.includes(word));
}

function isStateMatch({ id, name, page }: StateName, query?: string): boolean {
  return hasWords(`${page} ${name} ${id}`, query);
}

function isFlowMatch({ name, steps }: Flow, query: string): boolean {
  return hasWords([name, ...steps.map(({ action }) => action)].join(' '), query);
}

// One part of a list, from the place that the cursor names.
function takePart<Item>(items: readonly Item[], cursor: number, maxCount: number): ListPart<Item> {
  const part = takeFirstItems(items.slice(cursor), maxCount);
  const end = cursor + part.length;

  return { items: part, nextCursor: end < items.length ? end : null };
}

class BoardSearch {
  readonly #board: LocalBoard;
  readonly #configFile: ConfigFile;
  readonly #localPorts: readonly number[];

  public constructor(board: LocalBoard, configFile: ConfigFile, localPorts: readonly number[]) {
    this.#board = board;
    this.#configFile = configFile;
    this.#localPorts = localPorts;
  }

  public async search({
    changedOnly,
    cursor,
    query,
  }: SearchInput): Promise<ChangePart | PagePart | ResultPart> {
    if (changedOnly) {
      const { changes, missingStorybooks } = await this.#findChanges(query);
      const { items, nextCursor } = takePart(changes, cursor, MAX_STATES);

      return { missingStorybooks, nextCursor, states: items };
    }

    return query === undefined ? this.#listPages(cursor) : this.#findResults(query, cursor);
  }

  async #findResults(query: string, cursor: number): Promise<ResultPart> {
    const [flows, { missingStorybooks, states }] = await Promise.all([
      this.#board.listFlows(),
      this.#board.readStates(),
    ]);

    const results = [
      ...flows.flatMap((flow) => (isFlowMatch(flow, query) ? [this.#toFoundFlow(flow)] : [])),
      ...states.flatMap((state) =>
        isStateMatch(state, query) ? [{ ...state, type: 'state' as const }] : [],
      ),
    ];

    const { items, nextCursor } = takePart(results, cursor, MAX_STATES);

    return { missingStorybooks, nextCursor, results: items };
  }

  #toFoundFlow(flow: Flow): FoundFlow {
    return {
      file: this.#configFile.config.flows ?? null,
      link: `${this.#board.address}/${toFlowHref(flow.name)}`,
      name: flow.name,
      stateIds: [...listFlowStates(flow)],
      type: 'flow',
    };
  }

  async #listPages(cursor: number): Promise<PagePart> {
    const [{ missingStorybooks, states }, { board, counts, problem }] = await Promise.all([
      this.#board.readStates(),
      this.#countOpenComments(),
    ]);

    const pages = [...Map.groupBy(states, ({ page }) => page)].map(([page, { length }]) => ({
      link: `${this.#board.address}/${toScreenHref(page)}`,
      openCommentCount: counts === null ? null : (counts.get(page) ?? 0),
      page,
      stateCount: length,
    }));

    const { items, nextCursor } = takePart(pages, cursor, MAX_PAGES);

    return {
      commentsBoard: board,
      commentsProblem: problem,
      missingStorybooks,
      nextCursor,
      pages: items,
    };
  }

  // A person without a sign-in still sees the pages.
  async #countOpenComments(): Promise<OpenComments> {
    try {
      const board = await openCommentBoard(undefined, this.#localPorts);

      const threads = await findThreads(board, {
        after: 0,
        isWanted: () => true,
        maxCount: Infinity,
        status: 'open',
      });

      const byPage = Map.groupBy(threads, (thread) => readThreadPlace(thread)?.screen);

      return {
        board: board.name,
        counts: new Map([...byPage].map(([page, { length }]) => [page, length])),
        problem: null,
      };
    } catch (error) {
      return {
        board: null,
        counts: null,
        problem: error instanceof Error ? error.message : String(error),
      };
    }
  }

  // The board marks the same states as New and Removed: the ID of the story decides.
  async #findChanges(query?: string): Promise<StateChanges> {
    const { config } = this.#configFile;
    const server = await TeamServer.open(config);

    const [{ missingStorybooks, states }, firstBoardStates] = await Promise.all([
      this.#board.readStates(),
      server.listFirstBoardStates(),
    ]);

    const ids = new Set(states.map(({ id }) => id));
    const firstBoardIds = new Set(firstBoardStates.map(({ id }) => id));

    // A Storybook that is not built, or not in the settings any more, says nothing about its states.
    const missing = new Set(missingStorybooks);
    const builtStorybooks = config.storybooks.filter(({ prefix }) => !missing.has(prefix));

    const knownStates = firstBoardStates.filter(({ id }) =>
      builtStorybooks.some(({ prefix }) => id.startsWith(`${prefix}/`)),
    );

    const changes = [
      ...states.flatMap((state) =>
        firstBoardIds.has(state.id) || !isStateMatch(state, query)
          ? []
          : [{ ...state, change: 'new' as const }],
      ),
      ...knownStates.flatMap(({ id, name, page }) =>
        ids.has(id) || !isStateMatch({ id, name, page }, query)
          ? []
          : [{ change: 'removed' as const, id, name, page }],
      ),
    ];

    return { changes, missingStorybooks };
  }
}

export function addSearchTool(server: McpServer, localPorts: readonly number[]): void {
  server.registerTool(
    'search_board',
    {
      annotations: { openWorldHint: true, readOnlyHint: true },
      description:
        'Reads the board that runs on this computer. Without a query, it lists each page with its number of states and of open comments. commentsBoard names the board of the comments. With one, it finds states and flows, each with its story file and link. The other tools take the ID of a state from here. missingStorybooks names each Storybook that is not built, so its states are not in the answer.',
      inputSchema: SEARCH_INPUT,
      title: 'Search the board',
    },
    async (input) => {
      const configFile = await readNewerConfig();
      const board = await LocalBoard.open(localPorts, configFile);
      const search = new BoardSearch(board, configFile, localPorts);

      return toAnswer(JSON.stringify(await search.search(input)));
    },
  );
}
