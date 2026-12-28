import type { McpServer } from '@modelcontextprotocol/server';

import { z } from 'zod';

import { toFlowHref } from '#src/place-href.ts';

import { findThread } from './find-threads.ts';
import { toThreadLink } from './listed-thread.ts';
import { LocalBoard } from './local-board.ts';
import { readNewerConfig } from './read-newer-config.ts';
import { TeamServer } from './team-server.ts';
import { toAnswer } from './tool-answer.ts';
import { BOARD, STATE_ID, THREAD_ID } from './tool-input.ts';

const SHOW_INPUT = z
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

async function findLink(
  { board: boardName, flowName, stateId, threadId }: z.infer<typeof SHOW_INPUT>,
  localPorts: readonly number[],
): Promise<string> {
  const configFile = await readNewerConfig();

  if (threadId !== undefined) {
    const server = await TeamServer.open(configFile.config);
    const board = await server.openBoard(boardName);

    return toThreadLink(board, await findThread(board, threadId));
  }

  const localBoard = await LocalBoard.open(localPorts, configFile);

  if (stateId !== undefined) {
    const { link } = await localBoard.findState(stateId);

    return link;
  }

  const flows = await localBoard.listFlows();
  const flow = flows.find(({ name }) => name === flowName);

  if (flow === undefined) {
    throw new Error('The board has no flow with this name. Find the name with search_board.');
  }

  return `${localBoard.address}/${toFlowHref(flow.name)}`;
}

export function addShowTool(server: McpServer, localPorts: readonly number[]): void {
  server.registerTool(
    'show_on_board',
    {
      annotations: { openWorldHint: false, readOnlyHint: true },
      description:
        'Gives the link of one state, flow or thread on the board, for the person to open. It opens nothing itself.',
      inputSchema: SHOW_INPUT,
      title: 'Show on the board',
    },
    async (input) => toAnswer(JSON.stringify({ link: await findLink(input, localPorts) })),
  );
}
