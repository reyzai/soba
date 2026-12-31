import { z } from 'zod';

import { toFlowHref } from '#src/place-href.ts';

import { findThread } from './find-threads.ts';
import { toThreadLink } from './listed-thread.ts';
import { openThreadBoard } from './open-comment-board.ts';
import { openStateBoard } from './open-state-board.ts';
import { readNewerConfig } from './read-newer-config.ts';
import { findState } from './state-board.ts';
import { BOARD, STATE_ID, THREAD_ID } from './tool-input.ts';

// One place on a board, for the tools that show it to the person.
export const PLACE_INPUT = z
  .object({
    board: BOARD,
    flowName: z.string().optional().describe('The name of a flow from search_board.'),
    stateId: STATE_ID.optional(),
    threadId: THREAD_ID.optional(),
  })
  .refine(
    ({ flowName, stateId, threadId }) =>
      [flowName, stateId, threadId].filter((place) => place !== undefined).length === 1,
    'Give one of stateId, flowName and threadId.',
  );

export async function findPlaceLink(
  { board: boardName, flowName, stateId, threadId }: z.infer<typeof PLACE_INPUT>,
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

  const flows = await board.listFlows();
  const flow = flows.find(({ name }) => name === flowName);

  if (flow === undefined) {
    throw new Error('The board has no flow with this name. Find the name with search_board.');
  }

  return board.toLink(toFlowHref(flow.name));
}
