import type { Flow } from '#src/flow.ts';

export interface ListedState {
  // The story file, from the folder of the settings.
  readonly file: string | null;
  readonly id: string;
  readonly link: string;
  readonly name: string;
  readonly page: string;
}

export interface ListedStates {
  // The prefix of each Storybook that has no build, or one that nobody can read.
  readonly missingStorybooks: readonly string[];
  readonly states: readonly ListedState[];
}

// A board whose pages an agent can find and see: the one of this computer, or one of the server.
export interface StateBoard {
  // The address of a board of this computer, which needs no sign-in. Null for one of the server.
  readonly localAddress: string | null;
  // The folder of its Storybooks, on the origin of the pages.
  readonly pagesAddress: string;
  readonly listFlows: () => Promise<readonly Flow[]>;
  readonly readStates: () => Promise<ListedStates>;
  // The address of a place on the board.
  readonly toLink: (hash: string) => string;
}

// Each state once. Names every ID that the board does not have.
export async function findStates(
  board: StateBoard,
  ids: readonly string[],
): Promise<readonly ListedState[]> {
  const { missingStorybooks, states } = await board.readStates();
  const byId = new Map(states.map((state) => [state.id, state]));
  const unknownIds = ids.filter((id) => !byId.has(id));

  if (unknownIds.length > 0) {
    const missing =
      missingStorybooks.length === 0
        ? 'Find the ID with search_board.'
        : `These Storybooks are not built: ${missingStorybooks.join(', ')}`;

    throw new Error(`The board has no state with this ID: ${unknownIds.join(', ')}. ${missing}`);
  }

  return [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
}

export async function findState(board: StateBoard, id: string): Promise<ListedState> {
  const [state] = await findStates(board, [id]);

  if (state === undefined) {
    throw new Error('The board has no state with this ID.');
  }

  return state;
}
