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

export async function findState(board: StateBoard, id: string): Promise<ListedState> {
  const { missingStorybooks, states } = await board.readStates();
  const state = states.find((candidate) => candidate.id === id);

  if (state === undefined) {
    const missing = missingStorybooks.join(', ');

    throw new Error(
      missing === ''
        ? 'The board has no state with this ID. Find the ID with search_board.'
        : `The board has no state with this ID. These Storybooks are not built: ${missing}`,
    );
  }

  return state;
}
