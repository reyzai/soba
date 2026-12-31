import { z } from 'zod';

import { toFlowHref, toSelectionHref } from '#src/place-href.ts';

import { findThread } from './find-threads.ts';
import { toThreadLink } from './listed-thread.ts';
import { openThreadBoard } from './open-comment-board.ts';
import { openStateBoard } from './open-state-board.ts';
import { readNewerConfig } from './read-newer-config.ts';
import { findState, findStates } from './state-board.ts';
import { BOARD, STATE_ID, THREAD_ID } from './tool-input.ts';

// More pages than that are the whole board, and each one loads.
const MOST_STATES = 30;

// One place on a board, for the tools that show it to the person.
export const PLACE_INPUT = z
  .object({
    board: BOARD,
    flowName: z.string().optional().describe('The name of a flow from search_board.'),
    stateId: STATE_ID.optional(),
    stateIds: z
      .array(STATE_ID)
      .min(1)
      .max(MOST_STATES)
      .optional()
      .describe(
        'The IDs of several states, such as the ones that you changed. The board shows these alone on one canvas, in this order.',
      ),
    threadId: THREAD_ID.optional(),
  })
  .refine(
    ({ flowName, stateId, stateIds, threadId }) =>
      [flowName, stateId, stateIds, threadId].filter((place) => place !== undefined).length === 1,
    'Give one of stateId, stateIds, flowName and threadId.',
  );

export async function findPlaceLink(
  { board: boardName, flowName, stateId, stateIds, threadId }: z.infer<typeof PLACE_INPUT>,
  localPorts: readonly number[],
): Promise<string> {
  if (threadId !== undefined) {
    const board = await openThreadBoard(threadId, boardName, localPorts);

    return toThreadLink(board, await findThread(board, threadId));
  }

  const board = await openStateBoard(boardName, localPorts, await readNewerConfig());

  if (stateId !== undefined) {
    const { link } = await findState(board, stateId);

    return link;
  }

  if (stateIds !== undefined) {
    const [first, ...others] = await findStates(board, stateIds);

    // One state stands on its page, beside the others of it.
    return others.length === 0 && first !== undefined
      ? first.link
      : board.toLink(toSelectionHref([...new Set(stateIds)]));
  }

  const flows = await board.listFlows();
  const flow = flows.find(({ name }) => name === flowName);

  if (flow === undefined) {
    throw new Error('The board has no flow with this name. Find the name with search_board.');
  }

  return board.toLink(toFlowHref(flow.name));
}
