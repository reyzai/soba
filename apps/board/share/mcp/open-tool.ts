import type { McpServer } from '@modelcontextprotocol/server';

import type { AppFailure } from './mac-app.ts';

import { AppError, openInApp } from './mac-app.ts';
import { findPlaceLink, PLACE_INPUT } from './place-link.ts';
import { toAnswer } from './tool-answer.ts';

const FAILURES: Readonly<Record<AppFailure, string>> = {
  badRequest: 'The app does not know this request. The person updates the app.',
  closed: 'The Mac app of Soba is not installed, or it is older than this tool.',
  notShown: 'The app could not open a window.',
  signedOut: 'The person is not signed in. The app asks them to sign in.',
  unknownServer:
    'The app does not have the server of this board. The person adds it in the app. A board of this computer needs the port that the app knows, 6013.',
  unreachable: 'The server of the board gives no answer.',
};

export function addOpenTool(server: McpServer, localPorts: readonly number[]): void {
  server.registerTool(
    'open_in_soba',
    {
      annotations: { destructiveHint: false, openWorldHint: false, readOnlyHint: false },
      description:
        'Opens one state, several states together, a flow or a thread in the Mac app of Soba, in front of the person, and starts the app when it is closed. Use it when the person wants to look at something on the board. Never open a link of the board in a web browser. To look at a page yourself, use take_screenshot.',
      inputSchema: PLACE_INPUT,
      title: 'Open in Soba',
    },
    async (input) => {
      const link = await findPlaceLink(input, localPorts);

      try {
        await openInApp(link);
      } catch (error) {
        if (error instanceof AppError) {
          throw new TypeError(`${FAILURES[error.reason]} Give the person the link: ${link}`, {
            cause: error,
          });
        }

        throw error;
      }

      return toAnswer(JSON.stringify({ link, opened: true }));
    },
  );
}
