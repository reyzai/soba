import type { Plugin, ViteDevServer } from 'vite';

import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { LOCAL_BOARD_PATH, LocalComments } from '#share/local-comments.ts';
import { StoryServer } from '#share/story-server.ts';
import { BUILDS_PATH } from '#src/builds-path.ts';

async function addComments({ middlewares }: ViteDevServer): Promise<void> {
  const folder = await mkdtemp(path.join(tmpdir(), 'soba-local-comments-'));
  const stories = new StoryServer(folder, await LocalComments.open(folder));

  middlewares.use((request, response, next) => {
    if (request.url === BUILDS_PATH || request.url?.startsWith(LOCAL_BOARD_PATH) === true) {
      stories.answer(request, response, next);

      return;
    }

    next();
  });
}

// The comments of a computer, on the server of the tests. Its folder is in no git repository.
export const LOCAL_COMMENTS: Plugin = {
  configureServer: addComments,
  name: 'serve-local-comments',
};
