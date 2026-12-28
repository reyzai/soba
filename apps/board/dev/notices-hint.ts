import type { Plugin } from 'vite';

import { NOTICES_FILE } from '@soba/notices/notices-file';

const HINT = `The list of the licenses holds each package in the built client, and this server builds none.

Run \`bun run build\`, then read apps/board/dist/client/${NOTICES_FILE}.
`;

// Answers in place of the file that only a build writes.
export const NOTICES_HINT: Plugin = {
  apply: 'serve',
  configureServer({ middlewares }) {
    middlewares.use(`/${NOTICES_FILE}`, (_request, response) => {
      response.setHeader('content-type', 'text/plain; charset=utf-8');
      response.end(HINT);
    });
  },
  name: 'notices-hint',
};
