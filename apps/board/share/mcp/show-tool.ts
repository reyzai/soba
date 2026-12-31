import type { McpServer } from '@modelcontextprotocol/server';

import { findPlaceLink, PLACE_INPUT } from './place-link.ts';
import { toAnswer } from './tool-answer.ts';

export function addShowTool(server: McpServer, localPorts: readonly number[]): void {
  server.registerTool(
    'show_on_board',
    {
      annotations: { openWorldHint: false, readOnlyHint: true },
      description:
        'Gives the link of one state, of several states together, of a flow or of a thread on the board, to write into an answer for the person. It opens nothing. Never open the link in a web browser: open_in_soba shows the place in the app.',
      inputSchema: PLACE_INPUT,
      title: 'Show on the board',
    },
    async (input) => toAnswer(JSON.stringify({ link: await findPlaceLink(input, localPorts) })),
  );
}
